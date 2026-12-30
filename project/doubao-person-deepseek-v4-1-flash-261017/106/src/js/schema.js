/* ============================================================
   Schema 数据模型：字段元数据、默认值、归一化、校验、级联重命名/删除
   ============================================================ */
const SCHEMA_VERSION = '1.0';

const FIELD_TYPES = ['text', 'textarea', 'number', 'select', 'radio', 'checkbox', 'date', 'rate', 'switch', 'subtable', 'section'];

const FIELD_META = {
  text: { name: '单行文本', desc: '姓名 / 编号 / 短文本', group: 'basic', icon: 'text', tone: 'blue', keyPrefix: 'textField' },
  textarea: { name: '多行文本', desc: '说明 / 备注 / 长文本', group: 'basic', icon: 'textarea', tone: 'indigo', keyPrefix: 'textareaField' },
  number: { name: '数字 / 金额', desc: '数值 / 金额 / 计数', group: 'basic', icon: 'number', tone: 'teal', keyPrefix: 'numberField' },
  date: { name: '日期选择器', desc: '日期 / 起止时间', group: 'basic', icon: 'calendar', tone: 'cyan', keyPrefix: 'dateField' },
  select: { name: '下拉选择', desc: '单选下拉列表', group: 'choice', icon: 'select', tone: 'amber', keyPrefix: 'selectField' },
  radio: { name: '单选按钮组', desc: '平铺单选选项', group: 'choice', icon: 'radio', tone: 'violet', keyPrefix: 'radioGroup' },
  checkbox: { name: '多选框组', desc: '多选选项集合', group: 'choice', icon: 'checkbox', tone: 'pink', keyPrefix: 'checkboxGroup' },
  switch: { name: '布尔开关', desc: '是 / 否状态切换', group: 'choice', icon: 'toggle', tone: 'green', keyPrefix: 'switchField' },
  rate: { name: '星级评分', desc: '1~5 星评价', group: 'choice', icon: 'star', tone: 'orange', keyPrefix: 'rateField' },
  subtable: { name: '明细子表', desc: '可动态增删明细行', group: 'advanced', icon: 'table', tone: 'royal', keyPrefix: 'subtableField', badge: '动态行' },
  section: { name: '分组标题', desc: '表单区块分割标题', group: 'advanced', icon: 'section', tone: 'slate', keyPrefix: 'sectionField' }
};

const TYPE_GROUPS = [
  { id: 'basic', name: '基础输入', hint: '文本 / 数值 / 日期' },
  { id: 'choice', name: '选择控件', hint: '枚举 / 开关 / 评分' },
  { id: 'advanced', name: '高级组件', hint: '动态子表 / 分组布局' }
];

const OPTION_TYPES = ['select', 'radio', 'checkbox'];
const COLUMN_TYPES = ['text', 'number', 'select', 'date'];

const PATTERN_PRESETS = [
  { id: 'none', label: '不使用正则', pattern: '', message: '' },
  { id: 'phone', label: '手机号', pattern: '^1[3-9]\\d{9}$', message: '请输入正确的 11 位手机号' },
  { id: 'email', label: '邮箱', pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$', message: '请输入正确的邮箱地址' },
  { id: 'idcard', label: '身份证号', pattern: '^[1-9]\\d{5}(18|19|20)\\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\\d|3[01])\\d{3}[\\dXx]$', message: '请输入正确的 18 位身份证号' },
  { id: 'url', label: '网址', pattern: '^https?://[^\\s]+$', message: '请输入以 http:// 或 https:// 开头的网址' },
  { id: 'custom', label: '自定义正则', pattern: '', message: '' }
];

const RULE_OPS = [
  { id: 'eq', label: '等于', symbol: '=' },
  { id: 'neq', label: '不等于', symbol: '≠' },
  { id: 'contains', label: '包含', symbol: '⊇' },
  { id: 'not_contains', label: '不包含', symbol: '⊉' },
  { id: 'gt', label: '大于', symbol: '>' },
  { id: 'gte', label: '大于等于', symbol: '≥' },
  { id: 'lt', label: '小于', symbol: '<' },
  { id: 'lte', label: '小于等于', symbol: '≤' },
  { id: 'is_empty', label: '为空', symbol: '∅' },
  { id: 'is_not_empty', label: '不为空', symbol: '≠∅' }
];
const NO_VALUE_OPS = ['is_empty', 'is_not_empty'];
const NUMERIC_OPS = ['gt', 'gte', 'lt', 'lte'];

const ACTION_TYPES = [
  { id: 'visibility', label: '显隐联动', icon: 'eye', desc: '条件满足时显示，否则隐藏', short: '显隐' },
  { id: 'required', label: '必填联动', icon: 'checkCircle', desc: '条件满足时必填，否则选填', short: '必填' },
  { id: 'disabled', label: '禁用联动', icon: 'power', desc: '条件满足时禁用，否则启用', short: '禁用' },
  { id: 'formula', label: '公式计算', icon: 'zap', desc: '条件满足时按安全公式实时赋值', short: '公式' }
];

function str(v) {
  return v === undefined || v === null ? '' : String(v);
}

function nullableNumber(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function clampInt(v, min, max, fallback) {
  if (v === '' || v === null || v === undefined) return fallback;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function isValidKey(key) {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(String(key || ''));
}

function isNumericFieldType(type) {
  return type === 'number' || type === 'rate';
}

function normalizeOptions(opts) {
  if (!Array.isArray(opts)) return [];
  const out = [];
  opts.forEach((o) => {
    if (o && typeof o === 'object') {
      const label = str(o.label ?? o.value ?? '').trim();
      const value = str(o.value ?? o.label ?? '').trim();
      if (label !== '' || value !== '') out.push({ label: label || value, value: value || label });
    } else if (o !== undefined && o !== null && String(o).trim() !== '') {
      out.push({ label: String(o).trim(), value: String(o).trim() });
    }
  });
  return out;
}

function normalizeColumn(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const type = COLUMN_TYPES.includes(r.type) ? r.type : 'text';
  const col = {
    key: str(r.key).trim(),
    label: str(r.label).trim() || '未命名列',
    type,
    width: clampInt(r.width, 60, 420, 110),
    required: !!r.required,
    computed: type === 'number' && !!r.computed
  };
  if (type === 'select') {
    col.options = normalizeOptions(r.options);
  } else if (type === 'number') {
    col.min = nullableNumber(r.min);
    col.max = nullableNumber(r.max);
  } else if (type === 'text') {
    col.placeholder = str(r.placeholder);
  }
  return col;
}

function normalizeRows(rows, columns) {
  if (!Array.isArray(rows)) return [];
  return rows.map((r) => {
    const src = r && typeof r === 'object' ? r : {};
    const row = {};
    for (const c of columns || []) {
      if (c.type === 'number') row[c.key] = nullableNumber(src[c.key]) === null ? '' : nullableNumber(src[c.key]);
      else row[c.key] = str(src[c.key]);
    }
    return row;
  });
}

function normalizeField(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const type = FIELD_TYPES.includes(r.type) ? r.type : 'text';
  const id = typeof r.id === 'string' && r.id ? r.id : uid('f');
  const label = str(r.label).trim() !== '' ? str(r.label) : FIELD_META[type].name;
  if (type === 'section') {
    return { id, type, label, description: str(r.description), width: 100 };
  }
  const out = { id, type, key: str(r.key).trim(), label, width: r.width === 50 ? 50 : 100 };
  if (type === 'subtable') {
    out.description = str(r.description);
    out.required = !!r.required;
    out.columns = (Array.isArray(r.columns) ? r.columns : []).map(normalizeColumn);
    out.rows = normalizeRows(r.rows, out.columns);
    return out;
  }
  out.placeholder = str(r.placeholder);
  out.help = str(r.help);
  out.required = !!r.required;
  if (type === 'text') {
    out.defaultValue = str(r.defaultValue);
    out.pattern = str(r.pattern);
    out.patternMessage = str(r.patternMessage);
  } else if (type === 'textarea') {
    out.defaultValue = str(r.defaultValue);
    out.rows = clampInt(r.rows, 2, 10, 3);
    out.pattern = str(r.pattern);
    out.patternMessage = str(r.patternMessage);
  } else if (type === 'number') {
    out.defaultValue = nullableNumber(r.defaultValue) === null ? '' : nullableNumber(r.defaultValue);
    out.min = nullableNumber(r.min);
    out.max = nullableNumber(r.max);
    out.unit = str(r.unit);
  } else if (OPTION_TYPES.includes(type)) {
    out.options = normalizeOptions(r.options);
    if (type === 'checkbox') out.defaultValue = Array.isArray(r.defaultValue) ? r.defaultValue.map(String) : [];
    else out.defaultValue = r.defaultValue === null || r.defaultValue === undefined ? '' : String(r.defaultValue);
  } else if (type === 'date') {
    out.defaultValue = str(r.defaultValue);
  } else if (type === 'rate') {
    out.maxStars = clampInt(r.maxStars, 1, 10, 5);
    out.defaultValue = Math.max(0, Math.min(out.maxStars, Math.round(toNum(r.defaultValue))));
  } else if (type === 'switch') {
    out.defaultValue = !!r.defaultValue;
    out.onText = str(r.onText) || '开启';
    out.offText = str(r.offText) || '关闭';
  }
  return out;
}

function normalizeRule(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const conditions = Array.isArray(r.conditions) ? r.conditions : [];
  const actions = Array.isArray(r.actions) ? r.actions : [];
  return {
    id: typeof r.id === 'string' && r.id ? r.id : uid('r'),
    name: str(r.name).trim() || '未命名规则',
    enabled: r.enabled !== false,
    logic: r.logic === 'OR' ? 'OR' : 'AND',
    conditions: conditions.map((c) => ({
      field: str(c && c.field),
      op: RULE_OPS.some((o) => o.id === (c && c.op)) ? c.op : 'eq',
      value: c ? c.value : ''
    })),
    actions: actions.map((a) => {
      const type = ACTION_TYPES.some((t) => t.id === (a && a.type)) ? a.type : 'visibility';
      const out = { type, target: str(a && a.target) };
      if (type === 'formula') out.expr = str(a && a.expr);
      return out;
    })
  };
}

function normalizeSchema(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    schemaVersion: str(r.schemaVersion) || SCHEMA_VERSION,
    name: str(r.name).trim() || '未命名表单',
    description: str(r.description),
    submitText: str(r.submitText).trim() || '提交',
    fields: (Array.isArray(r.fields) ? r.fields : []).map(normalizeField),
    rules: (Array.isArray(r.rules) ? r.rules : []).map(normalizeRule)
  };
}

function makeBlankSchema() {
  return {
    schemaVersion: SCHEMA_VERSION,
    name: '未命名表单',
    description: '从左侧组件库拖拽或点击组件，开始搭建你的低代码表单。',
    submitText: '提交',
    fields: [],
    rules: []
  };
}

function getFieldByKey(schema, key) {
  return (schema.fields || []).find((f) => f.type !== 'section' && f.key === key) || null;
}

function getFieldById(schema, id) {
  return (schema.fields || []).find((f) => f.id === id) || null;
}

function getDataFields(schema) {
  return (schema.fields || []).filter((f) => f.type !== 'section');
}

function getScalarFields(schema) {
  return (schema.fields || []).filter((f) => f.type !== 'section' && f.type !== 'subtable');
}

function nextFieldKey(schema, type) {
  const prefix = (FIELD_META[type] && FIELD_META[type].keyPrefix) || 'field';
  const used = new Set(getDataFields(schema).map((f) => f.key));
  let n = 1;
  while (used.has(`${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
}

function makeDefaultOptions() {
  return [
    { label: '选项一', value: '选项一' },
    { label: '选项二', value: '选项二' },
    { label: '选项三', value: '选项三' }
  ];
}

function createField(schema, type) {
  const meta = FIELD_META[type] || FIELD_META.text;
  const id = uid('f');
  const baseLabel = meta.name;
  if (type === 'section') {
    return { id, type: 'section', label: '分组标题', description: '填写分组说明（选填）', width: 100 };
  }
  const key = nextFieldKey(schema, type);
  const base = { id, type, key, label: baseLabel, width: type === 'subtable' ? 100 : 50 };
  if (type === 'text') {
    return { ...base, placeholder: '请输入内容', help: '', required: false, defaultValue: '', pattern: '', patternMessage: '' };
  }
  if (type === 'textarea') {
    return { ...base, placeholder: '请输入内容', help: '', required: false, defaultValue: '', rows: 3, pattern: '', patternMessage: '' };
  }
  if (type === 'number') {
    return { ...base, placeholder: '请输入数字', help: '', required: false, defaultValue: '', min: null, max: null, unit: '' };
  }
  if (type === 'select') {
    return { ...base, placeholder: '请选择', help: '', required: false, defaultValue: '', options: makeDefaultOptions() };
  }
  if (type === 'radio') {
    return { ...base, placeholder: '', help: '', required: false, defaultValue: '选项一', options: makeDefaultOptions() };
  }
  if (type === 'checkbox') {
    return { ...base, placeholder: '', help: '', required: false, defaultValue: [], options: makeDefaultOptions() };
  }
  if (type === 'date') {
    return { ...base, placeholder: '', help: '', required: false, defaultValue: '' };
  }
  if (type === 'rate') {
    return { ...base, placeholder: '', help: '', required: false, defaultValue: 0, maxStars: 5 };
  }
  if (type === 'switch') {
    return { ...base, placeholder: '', help: '', required: false, defaultValue: false, onText: '开启', offText: '关闭' };
  }
  if (type === 'subtable') {
    return {
      ...base,
      description: '可动态添加 / 删除明细行',
      required: false,
      columns: [
        { key: 'name', label: '项目名称', type: 'text', width: 170, required: true, computed: false, placeholder: '请输入项目名称' },
        { key: 'qty', label: '数量', type: 'number', width: 88, required: false, computed: false, min: 0, max: null },
        { key: 'price', label: '单价', type: 'number', width: 100, required: false, computed: false, min: 0, max: null },
        { key: 'amount', label: '金额', type: 'number', width: 110, required: false, computed: true }
      ],
      rows: []
    };
  }
  return normalizeField({ id, type: 'text', key, label: baseLabel, width: 50 });
}

function cloneFieldForDuplicate(schema, field) {
  const copy = clone(field);
  copy.id = uid('f');
  if (copy.type !== 'section') {
    const base = copy.key + '_copy';
    const used = new Set(getDataFields(schema).map((f) => f.key));
    let key = base;
    let n = 2;
    while (used.has(key)) { key = `${base}${n}`; n += 1; }
    copy.key = key;
  }
  if (copy.label) copy.label = copy.label.replace(/(（副本）|（副本\d+）)$/g, '') + '（副本）';
  return copy;
}

/* ---------------- 公式目标与规则校验 ---------------- */

function parseFormulaTarget(target, schema) {
  const t = str(target).trim();
  if (!t) return null;
  if (t.includes('.')) {
    const parts = t.split('.');
    if (parts.length !== 2) return null;
    const sub = getFieldByKey(schema, parts[0]);
    if (!sub || sub.type !== 'subtable') return null;
    const col = (sub.columns || []).find((c) => c.key === parts[1]);
    if (!col) return null;
    return { kind: 'column', subtable: parts[0], column: parts[1], field: sub, columnDef: col, key: `${parts[0]}.${parts[1]}` };
  }
  const f = getFieldByKey(schema, t);
  if (!f || f.type === 'section') return null;
  return { kind: 'field', field: f, key: t };
}

function getFormulaTargetOptions(schema) {
  const out = [];
  for (const f of schema.fields || []) {
    if (f.type === 'number') out.push({ value: f.key, label: `${f.label}（${f.key}）` });
    if (f.type === 'subtable') {
      for (const c of f.columns || []) {
        if (c.type === 'number') out.push({ value: `${f.key}.${c.key}`, label: `${f.label} · ${c.label}（${f.key}.${c.key}）` });
      }
    }
  }
  return out;
}

function getActionTargetOptions(schema, actionType) {
  if (actionType === 'formula') return getFormulaTargetOptions(schema);
  return getDataFields(schema).map((f) => ({ value: f.key, label: `${f.label}（${f.key}）` }));
}

function getPatternPresetId(field) {
  const p = str(field.pattern);
  if (!p) return 'none';
  const hit = PATTERN_PRESETS.find((x) => x.id !== 'none' && x.id !== 'custom' && x.pattern === p);
  return hit ? hit.id : 'custom';
}

function collectFormulaEdges(schema, overrideRule, overrideIndex) {
  const rules = (schema.rules || []).map((r, i) => {
    if (overrideRule && i === overrideIndex) return overrideRule;
    return r;
  });
  if (overrideRule && (overrideIndex === undefined || overrideIndex < 0 || overrideIndex >= rules.length)) {
    rules.push(overrideRule);
  }
  const edges = {};
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    const isCandidate = !!overrideRule && (r === overrideRule);
    if (r.enabled === false && !isCandidate) continue;
    for (const a of r.actions || []) {
      if (a.type !== 'formula') continue;
      const parsed = parseFormulaTarget(a.target, schema);
      if (!parsed) continue;
      const rowSub = parsed.kind === 'column' ? parsed.subtable : null;
      const comp = compileExpr(a.expr, buildExprScope(schema, rowSub));
      const deps = comp.ok ? comp.deps : [];
      const mapped = deps.map((d) => (d.kind === 'column' ? `${d.subtable}.${d.column}` : d.key));
      // 多个公式动作指向同一目标时合并依赖，避免后写覆盖先写而漏检循环依赖
      const prev = edges[parsed.key] || [];
      edges[parsed.key] = Array.from(new Set(prev.concat(mapped)));
    }
  }
  return edges;
}

/**
 * 校验单条规则草稿。
 * @param {object} rule 规则对象（结构同 normalizeRule）
 * @param {object} schema 所属表单 Schema
 * @param {{selfIndex?: number}} opts 编辑已有规则时传其在 schema.rules 中的下标
 * @returns {string[]} 错误文案列表
 */
function validateRuleDraft(rule, schema, opts = {}) {
  const errors = [];
  const selfIndex = opts.selfIndex;
  const scalarFields = getScalarFields(schema);
  if (!str(rule.name).trim()) errors.push('请填写规则名称');
  if (rule.logic !== 'OR' && rule.logic !== 'AND') errors.push('条件组合方式只能是「全部满足」或「任一满足」');
  const conds = Array.isArray(rule.conditions) ? rule.conditions : [];
  conds.forEach((c, ci) => {
    const prefix = `条件 ${ci + 1}`;
    const f = getFieldByKey(schema, c.field);
    if (!f) { errors.push(`${prefix}：请选择参与判断的字段`); return; }
    if (f.type === 'subtable' || f.type === 'section') { errors.push(`${prefix}：字段「${f.label}」不支持参与条件判断`); return; }
    const opDef = RULE_OPS.find((o) => o.id === c.op);
    if (!opDef) { errors.push(`${prefix}：不支持的条件运算符`); return; }
    if (NO_VALUE_OPS.includes(c.op)) return;
    if (f.type === 'number' || f.type === 'rate') {
      if (NUMERIC_OPS.includes(c.op) || c.op === 'eq' || c.op === 'neq') {
        if (c.value === '' || c.value === null || c.value === undefined || !Number.isFinite(Number(c.value))) {
          errors.push(`${prefix}：字段「${f.label}」为数值类型，比较值必须是有效数字`);
        }
      }
    }
    if (f.type === 'date' && ['gt', 'gte', 'lt', 'lte', 'eq', 'neq'].includes(c.op)) {
      if (str(c.value).trim() === '') errors.push(`${prefix}：请选择用于比较的日期`);
    }
    if (f.type === 'select' || f.type === 'radio') {
      if (['eq', 'neq'].includes(c.op) && c.value !== '' && !(f.options || []).some((o) => o.value === String(c.value))) {
        // 允许历史值，不强制拦截
      }
    }
  });
  const actions = Array.isArray(rule.actions) ? rule.actions : [];
  if (actions.length === 0) errors.push('至少需要配置 1 个 THEN 动作');
  actions.forEach((a, ai) => {
    const prefix = `动作 ${ai + 1}`;
    if (!ACTION_TYPES.some((t) => t.id === a.type)) { errors.push(`${prefix}：不支持的动作类型`); return; }
    if (a.type === 'formula') {
      const parsed = parseFormulaTarget(a.target, schema);
      if (!parsed) { errors.push(`${prefix}：请选择公式的计算目标`); return; }
      const targetLabel = parsed.kind === 'column' ? `${parsed.field.label}.${parsed.columnDef.label}` : parsed.field.label;
      if (parsed.kind === 'field' && parsed.field.type !== 'number') {
        errors.push(`${prefix}：公式只能赋值给数字 / 金额字段（${targetLabel} 不是数字字段）`);
        return;
      }
      if (parsed.kind === 'column' && parsed.columnDef.type !== 'number') {
        errors.push(`${prefix}：公式只能赋值给数字列（${targetLabel} 不是数字列）`);
        return;
      }
      const expr = str(a.expr);
      if (!expr.trim()) { errors.push(`${prefix}：请填写计算公式`); return; }
      const rowSub = parsed.kind === 'column' ? parsed.subtable : null;
      const comp = compileExpr(expr, buildExprScope(schema, rowSub));
      if (!comp.ok) { errors.push(`${prefix}：公式有误 —— ${comp.error}`); return; }
      const selfDep = comp.deps.some((d) => (d.kind === 'column' ? `${d.subtable}.${d.column}` === parsed.key : d.key === parsed.key));
      if (selfDep) errors.push(`${prefix}：公式不能直接引用目标字段自身（${parsed.key}）`);
    } else {
      const f = getFieldByKey(schema, a.target);
      if (!f) errors.push(`${prefix}：请选择动作作用的字段`);
      else if (f.type === 'section') errors.push(`${prefix}：不能对分组标题执行联动动作`);
    }
  });
  // 跨规则循环依赖检测（仅当动作基本合法时）
  if (actions.some((a) => a.type === 'formula')) {
    const cand = normalizeRule(rule);
    const edges = collectFormulaEdges(schema, cand, selfIndex);
    const reported = new Set();
    for (const a of cand.actions) {
      if (a.type !== 'formula') continue;
      const parsed = parseFormulaTarget(a.target, schema);
      if (!parsed) continue;
      if (!edges[parsed.key]) continue;
      const cyc = findFormulaCycle(parsed.key, edges);
      if (cyc && !reported.has(parsed.key)) {
        reported.add(parsed.key);
        errors.push(`公式存在循环依赖：${cyc.join(' → ')}`);
      }
    }
  }
  const uniq = [];
  for (const e of errors) if (!uniq.includes(e)) uniq.push(e);
  return uniq;
}

/**
 * 校验手写 / 导入的 Schema 原始对象，返回中文错误列表（空数组表示通过）。
 */
function validateSchemaRaw(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return ['Schema 根节点必须是一个 JSON 对象'];
  if (raw.fields !== undefined && !Array.isArray(raw.fields)) { errors.push('fields 必须是数组'); return errors; }
  if (!Array.isArray(raw.fields)) { errors.push('缺少 fields 数组（没有字段的表单请写 "fields": []）'); return errors; }
  if (raw.rules !== undefined && !Array.isArray(raw.rules)) errors.push('rules 必须是数组');
  if (raw.name !== undefined && typeof raw.name !== 'string') errors.push('name 必须是字符串');
  if (raw.description !== undefined && typeof raw.description !== 'string') errors.push('description 必须是字符串');
  if (raw.submitText !== undefined && typeof raw.submitText !== 'string') errors.push('submitText 必须是字符串');

  const seenKeys = new Map();
  const seenIds = new Set();
  raw.fields.forEach((f, i) => {
    const p = `fields[${i}]`;
    if (!f || typeof f !== 'object' || Array.isArray(f)) { errors.push(`${p}：字段定义必须是对象`); return; }
    if (typeof f.id === 'string') {
      if (seenIds.has(f.id)) errors.push(`${p}.id：字段 id “${f.id}” 重复`);
      seenIds.add(f.id);
    }
    if (!FIELD_TYPES.includes(f.type)) { errors.push(`${p}.type：不支持的字段类型 “${String(f.type ?? '')}”`); return; }
    if (f.label !== undefined && typeof f.label !== 'string') errors.push(`${p}.label：必须是字符串`);
    if (typeof f.label === 'string' && f.type !== 'section' && !f.label.trim()) errors.push(`${p}.label：字段标签不能为空`);
    if (f.width !== undefined && f.width !== 50 && f.width !== 100) errors.push(`${p}.width：栅格宽度只能是 50 或 100`);
    if (f.type === 'section') return;
    const key = typeof f.key === 'string' ? f.key.trim() : '';
    if (!key) errors.push(`${p}.key：字段键名 key 不能为空`);
    else if (!isValidKey(key)) errors.push(`${p}.key：“${key}” 不合法（仅允许字母、数字、下划线，且不能以数字开头）`);
    else if (seenKeys.has(key)) errors.push(`${p}.key：字段键名 “${key}” 与 fields[${seenKeys.get(key)}] 重复`);
    else seenKeys.set(key, i);

    if (f.defaultValue !== undefined && f.type === 'number') {
      if (f.defaultValue !== '' && f.defaultValue !== null && !Number.isFinite(Number(f.defaultValue))) errors.push(`${p}.defaultValue：数字字段默认值必须是有效数字或空字符串`);
    }
    if (f.type === 'checkbox' && f.defaultValue !== undefined && !Array.isArray(f.defaultValue)) errors.push(`${p}.defaultValue：多选框默认值必须是数组`);
    if (f.type === 'rate' && f.defaultValue !== undefined && !Number.isFinite(Number(f.defaultValue))) errors.push(`${p}.defaultValue：星级评分默认值必须是数字`);
    if (f.pattern !== undefined && typeof f.pattern !== 'string') errors.push(`${p}.pattern：正则表达式必须是字符串`);
    if (typeof f.pattern === 'string' && f.pattern.trim() !== '') {
      try { new RegExp(f.pattern); } catch (e) { errors.push(`${p}.pattern：正则表达式不合法 —— ${e.message}`); }
    }
    if (f.type === 'number' || f.type === 'rate') {
      if (f.min !== undefined && f.min !== null && !Number.isFinite(Number(f.min))) errors.push(`${p}.min：最小值必须是数字或 null`);
      if (f.max !== undefined && f.max !== null && !Number.isFinite(Number(f.max))) errors.push(`${p}.max：最大值必须是数字或 null`);
      if (f.min !== undefined && f.min !== null && f.max !== undefined && f.max !== null && Number(f.min) > Number(f.max)) errors.push(`${p}：最小值 min 不能大于最大值 max`);
    }
    if (OPTION_TYPES.includes(f.type)) {
      if (!Array.isArray(f.options) || f.options.length === 0) errors.push(`${p}.options：${FIELD_META[f.type].name}至少需要 1 个选项`);
      else {
        const vals = new Set();
        f.options.forEach((o, oi) => {
          if (!o || typeof o !== 'object' || Array.isArray(o)) { errors.push(`${p}.options[${oi}]：必须是 { label, value } 对象`); return; }
          if (typeof o.label !== 'string' || !o.label.trim()) errors.push(`${p}.options[${oi}].label：不能为空`);
          if (typeof o.value !== 'string' || !o.value.trim()) errors.push(`${p}.options[${oi}].value：不能为空`);
          else if (vals.has(o.value)) errors.push(`${p}.options[${oi}].value：选项值 “${o.value}” 重复`);
          else vals.add(o.value);
        });
      }
    }
    if (f.type === 'subtable') {
      if (!Array.isArray(f.columns) || f.columns.length === 0) errors.push(`${p}.columns：明细子表至少需要 1 列`);
      else {
        const colKeys = new Set();
        f.columns.forEach((c, ci) => {
          const cp = `${p}.columns[${ci}]`;
          if (!c || typeof c !== 'object' || Array.isArray(c)) { errors.push(`${cp}：列定义必须是对象`); return; }
          if (!COLUMN_TYPES.includes(c.type)) errors.push(`${cp}.type：列类型只能是 text / number / select / date`);
          const ck = typeof c.key === 'string' ? c.key.trim() : '';
          if (!ck) errors.push(`${cp}.key：列键名 key 不能为空`);
          else if (!isValidKey(ck)) errors.push(`${cp}.key：“${ck}” 不合法（仅允许字母、数字、下划线，且不能以数字开头）`);
          else if (colKeys.has(ck)) errors.push(`${cp}.key：列键名 “${ck}” 重复`);
          else colKeys.add(ck);
          if (typeof c.label !== 'string' || !c.label.trim()) errors.push(`${cp}.label：列名称不能为空`);
          if (c.type === 'select') {
            if (!Array.isArray(c.options) || c.options.length === 0) errors.push(`${cp}.options：下拉列至少需要 1 个选项`);
            else if (c.options.some((o) => !o || typeof o.label !== 'string' || typeof o.value !== 'string')) errors.push(`${cp}.options：每个选项必须包含 label 与 value 字符串`);
          }
          if (c.computed && c.type !== 'number') errors.push(`${cp}.computed：只有 number 类型的列可以标记为 computed`);
        });
      }
      if (f.rows !== undefined && !Array.isArray(f.rows)) errors.push(`${p}.rows：初始行必须是数组`);
      if (Array.isArray(f.rows) && Array.isArray(f.columns)) {
        f.rows.forEach((row, ri) => {
          if (!row || typeof row !== 'object' || Array.isArray(row)) { errors.push(`${p}.rows[${ri}]：每一行必须是对象`); return; }
        });
      }
    }
  });

  const rawRules = Array.isArray(raw.rules) ? raw.rules : [];
  if (rawRules.length) {
    let normalized = null;
    try { normalized = normalizeSchema(raw); } catch (e) { normalized = null; }
    if (normalized) {
      rawRules.forEach((r, i) => {
        if (!r || typeof r !== 'object' || Array.isArray(r)) { errors.push(`rules[${i}]：规则必须是对象`); return; }
        if (r.actions !== undefined && !Array.isArray(r.actions)) { errors.push(`rules[${i}].actions：必须是数组`); return; }
        if (r.conditions !== undefined && !Array.isArray(r.conditions)) { errors.push(`rules[${i}].conditions：必须是数组`); return; }
        const rule = normalized.rules[i];
        const ruleErrors = validateRuleDraft(rule, normalized, { selfIndex: i });
        ruleErrors.forEach((msg) => errors.push(`rules[${i}]（${rule.name}）：${msg}`));
      });
    }
  }
  return errors;
}

/* ---------------- 字段变更级联 ---------------- */

function validateNewFieldKey(schema, fieldId, newKey) {
  const key = str(newKey).trim();
  if (!key) return '字段键名不能为空';
  if (!isValidKey(key)) return '仅允许字母、数字、下划线，且不能以数字开头';
  const dup = getDataFields(schema).find((f) => f.id !== fieldId && f.key === key);
  if (dup) return `键名已被「${dup.label}」占用`;
  return '';
}

function renameFieldKeyCascade(schema, oldKey, newKey) {
  if (!oldKey || !newKey || oldKey === newKey) return;
  const field = getFieldByKey(schema, oldKey);
  if (!field) return;
  field.key = newKey;
  for (const r of schema.rules || []) {
    for (const c of r.conditions || []) if (c.field === oldKey) c.field = newKey;
    for (const a of r.actions || []) {
      if (a.target === oldKey) a.target = newKey;
      else if (a.target && a.target.startsWith(oldKey + '.')) a.target = newKey + a.target.slice(oldKey.length);
      if (a.type === 'formula') {
        a.expr = replaceIdentifiersInExpr(a.expr, (word) => (word === oldKey ? newKey : word));
      }
    }
  }
}

function renameColumnKeyCascade(schema, subKey, oldCol, newCol) {
  const sub = getFieldByKey(schema, subKey);
  if (!sub || sub.type !== 'subtable' || !oldCol || !newCol || oldCol === newCol) return;
  const col = sub.columns.find((c) => c.key === oldCol);
  if (!col) return;
  const colIndex = sub.columns.indexOf(col);
  col.key = newCol;
  sub.rows = (sub.rows || []).map((row) => {
    const next = {};
    sub.columns.forEach((c) => { next[c.key] = row[c.key] !== undefined ? row[c.key] : ''; });
    return next;
  });
  for (const r of schema.rules || []) {
    for (const a of r.actions || []) {
      if (a.target === `${subKey}.${oldCol}`) a.target = `${subKey}.${newCol}`;
      if (a.type === 'formula' && a.expr) {
        const parsed = parseFormulaTarget(a.target, schema);
        const isRowFormula = parsed && parsed.kind === 'column' && parsed.subtable === subKey;
        a.expr = replaceIdentifiersInExpr(a.expr, (word, src, i) => {
          if (word !== oldCol) return word;
          if (isRowFormula) return newCol;
          // 其它公式中只替换 “subKey.oldCol” 形式的点号引用
          let p = i - 1;
          while (p >= 0 && /\s/.test(src[p])) p -= 1;
          if (p < 0 || src[p] !== '.') return word;
          let q = p - 1;
          while (q >= 0 && /\s/.test(src[q])) q -= 1;
          const end = q + 1;
          let s = q;
          while (s >= 0 && /[A-Za-z0-9_\u4e00-\u9fa5]/.test(src[s])) s -= 1;
          const prevWord = src.slice(s + 1, end);
          return prevWord === subKey ? newCol : word;
        });
      }
    }
  }
}

/**
 * 删除字段并清理相关联动规则；返回清理统计。
 */
function deleteFieldCascade(schema, fieldId) {
  const idx = (schema.fields || []).findIndex((f) => f.id === fieldId);
  if (idx < 0) return { removed: null, rulesChanged: 0, rulesRemoved: 0 };
  const field = schema.fields[idx];
  let rulesChanged = 0;
  let rulesRemoved = 0;
  if (field.type !== 'section') {
    const key = field.key;
    const nextRules = [];
    for (const rule of schema.rules || []) {
      let changed = false;
      const nextConds = (rule.conditions || []).filter((c) => {
        if (c.field === key) { changed = true; return false; }
        return true;
      });
      const nextActs = [];
      for (const a of rule.actions || []) {
        let remove = false;
        if (a.target === key || (a.target && a.target.startsWith(key + '.'))) remove = true;
        if (!remove && a.type === 'formula') {
          const parsed = parseFormulaTarget(a.target, schema);
          const rowSub = parsed && parsed.kind === 'column' ? parsed.subtable : null;
          const comp = compileExpr(a.expr, buildExprScope(schema, rowSub));
          if (!comp.ok) {
            // 如果移除字段后公式无法解析，检查是否引用了被删除字段
            const bare = new RegExp(`(^|[^A-Za-z0-9_])${key}([^A-Za-z0-9_]|$)`);
            if (bare.test(a.expr)) remove = true;
          } else if (comp.deps.some((d) => (d.kind === 'column' ? d.subtable === key : d.key === key))) {
            remove = true;
          }
        }
        if (remove) { changed = true; } else { nextActs.push(a); }
      }
      if (changed) rulesChanged += 1;
      if (nextActs.length === 0) {
        if (changed) rulesRemoved += 1;
        continue;
      }
      nextRules.push({ ...rule, conditions: nextConds, actions: nextActs });
    }
    schema.rules = nextRules;
  }
  schema.fields.splice(idx, 1);
  return { removed: field, rulesChanged, rulesRemoved };
}

function getRuleActionSummary(action, schema) {
  const targetField = getFieldByKey(schema, action.target);
  let targetLabel = action.target;
  if (action.target && action.target.includes('.')) {
    const parsed = parseFormulaTarget(action.target, schema);
    if (parsed) targetLabel = `${parsed.field.label} · ${parsed.columnDef.label}`;
  } else if (targetField) {
    targetLabel = targetField.label;
  }
  const def = ACTION_TYPES.find((t) => t.id === action.type);
  if (action.type === 'formula') return `${def ? def.label : '公式'}：${targetLabel} = ${action.expr || '（未填写公式）'}`;
  if (action.type === 'visibility') return `显隐：${targetLabel}（条件满足时显示，否则隐藏）`;
  if (action.type === 'required') return `必填：${targetLabel}（条件满足时必填）`;
  if (action.type === 'disabled') return `禁用：${targetLabel}（条件满足时禁用）`;
  return `${def ? def.label : action.type}：${targetLabel}`;
}

function getRuleConditionSummary(cond, schema) {
  const f = getFieldByKey(schema, cond.field);
  const opDef = RULE_OPS.find((o) => o.id === cond.op);
  const fieldLabel = f ? f.label : cond.field || '未选择字段';
  if (NO_VALUE_OPS.includes(cond.op)) return `${fieldLabel} ${opDef ? opDef.label : cond.op}`;
  let v = cond.value;
  if (f && f.type === 'switch') v = exprBool(cond.value) ? '是（true）' : '否（false）';
  else if (f && OPTION_TYPES.includes(f.type)) {
    const opt = (f.options || []).find((o) => o.value === String(cond.value));
    v = opt ? opt.label : cond.value;
  } else if (v === '' || v === null || v === undefined) v = '（空）';
  return `${fieldLabel} ${opDef ? opDef.label : cond.op} ${v}`;
}

function getRuleSummaryText(rule, schema) {
  const conds = rule.conditions || [];
  let condText = '始终执行';
  if (conds.length) {
    const joiner = rule.logic === 'OR' ? ' 或 ' : ' 且 ';
    condText = conds.map((c) => getRuleConditionSummary(c, schema)).join(joiner);
  }
  const actText = (rule.actions || []).map((a) => getRuleActionSummary(a, schema)).join('；');
  return `当 ${condText} 时 → ${actText || '（未配置动作）'}`;
}

function schemaToJSON(schema) {
  return JSON.stringify(schema, null, 2);
}