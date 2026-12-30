/* ============================================================
   表单联动求值引擎：显隐 / 必填 / 禁用 / 公式多轮收敛求值
   + 填报校验 + 结构化提交凭证生成
   ============================================================ */
const exprCompileCache = new Map();

function clearExprCache() {
  exprCompileCache.clear();
}

function normalizeCellForColumn(col, v) {
  if (col.type === 'number') {
    if (v === '' || v === null || v === undefined) return '';
    const n = Number(v);
    return Number.isFinite(n) ? n : '';
  }
  return v === null || v === undefined ? '' : String(v);
}

function buildInitialValues(schema) {
  const values = {};
  for (const f of schema.fields || []) {
    if (f.type === 'section') continue;
    if (f.type === 'subtable') {
      values[f.key] = (f.rows || []).map((r) => {
        const row = {};
        for (const c of f.columns || []) row[c.key] = normalizeCellForColumn(c, r ? r[c.key] : '');
        return row;
      });
    } else if (f.type === 'checkbox') {
      values[f.key] = Array.isArray(f.defaultValue) ? f.defaultValue.map(String) : [];
    } else if (f.type === 'switch') {
      values[f.key] = !!f.defaultValue;
    } else if (f.type === 'number') {
      values[f.key] = f.defaultValue === '' || f.defaultValue === null || f.defaultValue === undefined ? '' : Number(f.defaultValue);
    } else if (f.type === 'rate') {
      values[f.key] = toNum(f.defaultValue);
    } else {
      values[f.key] = f.defaultValue === undefined || f.defaultValue === null ? '' : String(f.defaultValue);
    }
  }
  return values;
}

function ensureValuesShape(schema, rawValues) {
  const src = rawValues && typeof rawValues === 'object' ? rawValues : {};
  const values = clone(src);
  for (const f of schema.fields || []) {
    if (f.type === 'section') continue;
    if (f.type === 'subtable') {
      if (!Array.isArray(values[f.key])) values[f.key] = [];
      values[f.key] = values[f.key].map((row) => {
        const out = {};
        for (const c of f.columns || []) out[c.key] = row && row[c.key] !== undefined ? row[c.key] : '';
        return out;
      });
    } else if (f.type === 'checkbox') {
      if (!Array.isArray(values[f.key])) values[f.key] = [];
    } else if (f.type === 'switch') {
      if (values[f.key] === undefined) values[f.key] = false;
    } else if (values[f.key] === undefined) {
      values[f.key] = '';
    }
  }
  return values;
}

function conditionMatches(cond, values, fieldMap) {
  const f = fieldMap[cond.field];
  if (!f) return false;
  const actual = values[cond.field];
  const expected = cond.value;
  const op = cond.op;
  if (op === 'is_empty') return isBlankValue(actual);
  if (op === 'is_not_empty') return !isBlankValue(actual);
  if (op === 'contains' || op === 'not_contains') {
    let has;
    if (Array.isArray(actual)) has = actual.map(String).includes(String(expected));
    else has = String(actual ?? '').includes(String(expected));
    return op === 'contains' ? has : !has;
  }
  if (op === 'eq' || op === 'neq') {
    let eq;
    if (f.type === 'switch') {
      eq = exprBool(actual) === exprBool(expected);
    } else if (f.type === 'number' || f.type === 'rate') {
      if (isBlankValue(actual) && isBlankValue(expected)) eq = true;
      else if (isBlankValue(actual) || isBlankValue(expected)) eq = false;
      else eq = toNum(actual) === toNum(expected);
    } else if (f.type === 'checkbox') {
      const a = Array.isArray(actual) ? actual.map(String).sort() : [];
      const b = Array.isArray(expected) ? expected.map(String).sort() : [String(expected ?? '')];
      eq = a.length === b.length && a.every((v, i) => v === b[i]);
    } else {
      eq = String(actual ?? '') === String(expected ?? '');
    }
    return op === 'eq' ? eq : !eq;
  }
  if (op === 'gt' || op === 'gte' || op === 'lt' || op === 'lte') {
    let cmp = 0;
    if (f.type === 'date') {
      const a = String(actual ?? '').trim();
      const b = String(expected ?? '').trim();
      if (!a || !b) return false;
      cmp = a < b ? -1 : a > b ? 1 : 0;
    } else {
      if (isBlankValue(actual) || isBlankValue(expected)) return false;
      const a = toNum(actual);
      const b = toNum(expected);
      cmp = a < b ? -1 : a > b ? 1 : 0;
    }
    if (op === 'gt') return cmp > 0;
    if (op === 'gte') return cmp >= 0;
    if (op === 'lt') return cmp < 0;
    return cmp <= 0;
  }
  return false;
}

function evaluateConditions(rule, values, fieldMap) {
  const conds = rule.conditions || [];
  if (conds.length === 0) return true;
  const results = conds.map((c) => conditionMatches(c, values, fieldMap));
  return rule.logic === 'OR' ? results.some(Boolean) : results.every(Boolean);
}

function evalFormulaCompiled(expr, schema, values, rowDef, row) {
  const rowSubKey = rowDef ? rowDef.key : '';
  const cacheKey = rowSubKey + '|' + expr;
  let compiled = exprCompileCache.get(cacheKey);
  if (!compiled) {
    compiled = compileExpr(expr, buildExprScope(schema, rowSubKey || null));
    exprCompileCache.set(cacheKey, compiled);
  }
  if (!compiled.ok) return { ok: false, error: compiled.error };
  return { ok: true, value: evaluateCompiledExpr(compiled, values, rowDef, row) };
}

/**
 * 核心联动求值：多轮迭代直到公式值收敛，保证公式顺序无关、条件可依赖计算结果。
 */
function evaluateForm(schema, rawValues) {
  const values = ensureValuesShape(schema, rawValues);
  const fieldMap = {};
  for (const f of schema.fields || []) {
    if (f.type !== 'section') fieldMap[f.key] = f;
  }
  const rules = (schema.rules || []).filter((r) => r.enabled !== false);
  const maxPasses = 8;
  let states = {};
  let computed = new Set();
  let formulaMap = {};
  let activeRules = [];
  let passes = 0;

  for (let pass = 0; pass < maxPasses; pass++) {
    passes = pass + 1;
    let changed = false;
    states = {};
    for (const f of schema.fields || []) {
      if (f.type === 'section') continue;
      states[f.key] = { visible: true, required: !!f.required, disabled: false };
    }
    computed = new Set();
    formulaMap = {};
    activeRules = [];
    for (const rule of rules) {
      let active = false;
      try {
        active = evaluateConditions(rule, values, fieldMap);
      } catch (e) {
        active = false;
      }
      if (active) activeRules.push(rule.id);
      for (const act of rule.actions || []) {
        if (act.type === 'visibility') {
          const st = states[act.target];
          if (st && !active) st.visible = false;
        } else if (act.type === 'required') {
          const st = states[act.target];
          if (st && active) st.required = true;
        } else if (act.type === 'disabled') {
          const st = states[act.target];
          if (st && active) st.disabled = true;
        } else if (act.type === 'formula') {
          const parsed = parseFormulaTarget(act.target, schema);
          if (!parsed) continue;
          if (parsed.kind === 'field') {
            if (!active) continue;
            computed.add(act.target);
            formulaMap[act.target] = act.expr;
            const res = evalFormulaCompiled(act.expr, schema, values, null, null);
            if (res.ok) {
              if (values[act.target] !== res.value) {
                values[act.target] = res.value;
                changed = true;
              }
            }
          } else if (parsed.kind === 'column') {
            if (!active) continue;
            const rows = values[parsed.subtable];
            if (!Array.isArray(rows)) continue;
            computed.add(parsed.key);
            formulaMap[parsed.key] = act.expr;
            for (const row of rows) {
              if (!row || typeof row !== 'object') continue;
              const res = evalFormulaCompiled(act.expr, schema, values, parsed.field, row);
              if (res.ok && row[parsed.column] !== res.value) {
                row[parsed.column] = res.value;
                changed = true;
              }
            }
          }
        }
      }
    }
    if (!changed && pass >= 1) break;
  }
  return { values, states, computed, formulaMap, activeRules, passes };
}

function evaluateSchemaDefaults(schema) {
  return evaluateForm(schema, buildInitialValues(schema));
}

/**
 * 填报校验：返回错误列表 [{key, row?, col?, message}]
 */
function validateFormValues(schema, evalResult) {
  const values = evalResult.values || {};
  const states = evalResult.states || {};
  const computed = evalResult.computed || new Set();
  const errors = [];

  for (const f of schema.fields || []) {
    if (f.type === 'section' || f.type === 'subtable') continue;
    const st = states[f.key] || { visible: true, required: !!f.required, disabled: false };
    if (!st.visible) continue;
    if (computed.has(f.key)) continue;
    const v = values[f.key];
    if (st.required) {
      if (f.type === 'checkbox') {
        if (!Array.isArray(v) || v.length === 0) { errors.push({ key: f.key, message: `请至少选择一项「${f.label}」` }); continue; }
      } else if (f.type === 'switch') {
        if (!exprBool(v)) errors.push({ key: f.key, message: `请开启「${f.label}」` });
      } else if (f.type === 'rate') {
        if (toNum(v) <= 0) { errors.push({ key: f.key, message: `请为「${f.label}」评分` }); continue; }
      } else if (isBlankValue(v)) {
        const needSelect = ['select', 'radio', 'date'].includes(f.type);
        errors.push({ key: f.key, message: `${needSelect ? '请选择' : '请填写'}「${f.label}」` });
        continue;
      }
    }
    if (st.disabled) continue;
    if (f.type === 'number') {
      if (!isBlankValue(v)) {
        const n = Number(v);
        if (!Number.isFinite(n)) {
          errors.push({ key: f.key, message: `「${f.label}」必须是有效数字` });
        } else {
          if (f.min !== null && f.min !== undefined && n < f.min) {
            errors.push({ key: f.key, message: `「${f.label}」不能小于 ${f.min}${f.unit || ''}` });
          }
          if (f.max !== null && f.max !== undefined && n > f.max) {
            errors.push({ key: f.key, message: `「${f.label}」不能大于 ${f.max}${f.unit || ''}` });
          }
        }
      }
    } else if (f.type === 'rate') {
      if (st.required && toNum(v) <= 0) errors.push({ key: f.key, message: `请为「${f.label}」评分` });
    } else if ((f.type === 'text' || f.type === 'textarea') && f.pattern && !isBlankValue(v)) {
      try {
        const re = new RegExp(f.pattern);
        if (!re.test(String(v))) errors.push({ key: f.key, message: f.patternMessage || `「${f.label}」格式不正确` });
      } catch (e) { /* 无效正则已在 Schema 校验阶段拦截 */ }
    }
  }

  for (const f of schema.fields || []) {
    if (f.type !== 'subtable') continue;
    const st = states[f.key] || { visible: true, required: !!f.required, disabled: false };
    if (!st.visible || st.disabled) continue;
    const rows = Array.isArray(values[f.key]) ? values[f.key] : [];
    if (st.required && rows.length === 0) {
      errors.push({ key: f.key, message: `请至少添加一行「${f.label}」明细` });
      continue;
    }
    rows.forEach((row, ri) => {
      for (const c of f.columns || []) {
        if (c.computed) continue;
        const cv = row ? row[c.key] : '';
        const pushErr = (msg) => errors.push({ key: f.key, row: ri, col: c.key, message: `第 ${ri + 1} 行「${c.label}」${msg}` });
        if (c.required && isBlankValue(cv)) { pushErr('不能为空'); continue; }
        if (c.type === 'number' && !isBlankValue(cv)) {
          const n = Number(cv);
          if (!Number.isFinite(n)) pushErr('必须是有效数字');
          else {
            if (c.min !== null && c.min !== undefined && n < c.min) pushErr(`不能小于 ${c.min}`);
            if (c.max !== null && c.max !== undefined && n > c.max) pushErr(`不能大于 ${c.max}`);
          }
        }
      }
    });
  }
  return errors;
}

function buildSubmission(schema, evalResult, elapsedMs = 0) {
  const { values, states, computed, activeRules } = evalResult;
  const data = {};
  let visibleFieldCount = 0;
  let subtableRowCount = 0;
  for (const f of schema.fields || []) {
    if (f.type === 'section') continue;
    const st = states[f.key] || { visible: true, required: !!f.required, disabled: false };
    if (!st.visible) continue;
    visibleFieldCount += 1;
    if (f.type === 'subtable') {
      const rows = Array.isArray(values[f.key]) ? values[f.key] : [];
      data[f.key] = rows.map((row) => {
        const out = {};
        for (const c of f.columns || []) {
          out[c.key] = c.type === 'number' ? (isBlankValue(row[c.key]) ? null : Number(row[c.key])) : String(row[c.key] ?? '');
        }
        return out;
      });
      subtableRowCount += rows.length;
    } else if (f.type === 'number') {
      data[f.key] = isBlankValue(values[f.key]) ? null : Number(values[f.key]);
    } else if (f.type === 'switch') {
      data[f.key] = !!values[f.key];
    } else if (f.type === 'checkbox') {
      data[f.key] = Array.isArray(values[f.key]) ? values[f.key].slice() : [];
    } else if (f.type === 'rate') {
      data[f.key] = toNum(values[f.key]);
    } else {
      data[f.key] = values[f.key] === undefined || values[f.key] === null ? '' : String(values[f.key]);
    }
  }
  const now = new Date();
  const datePart = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;
  const randPart = Math.random().toString(36).slice(2, 8).toUpperCase();
  return {
    submissionId: `FF-${datePart}-${randPart}`,
    formName: schema.name,
    schemaVersion: schema.schemaVersion || SCHEMA_VERSION,
    submittedAt: formatDateTime(now),
    status: 'validated',
    validation: {
      passed: true,
      ruleCount: (schema.rules || []).length,
      activeRuleCount: activeRules.length,
      visibleFieldCount,
      subtableRowCount,
      elapsedMs: Math.max(0, Math.round(elapsedMs))
    },
    data
  };
}

/** 供设计态卡片展示：默认值下的求值结果与规则占用关系 */
function buildDesignInsights(schema) {
  const res = evaluateSchemaDefaults(schema);
  const controlled = {};
  const formulaTargets = {};
  for (const r of schema.rules || []) {
    for (const a of r.actions || []) {
      if (a.type === 'formula') {
        formulaTargets[a.target] = { expr: a.expr, ruleName: r.name, enabled: r.enabled !== false };
        continue;
      }
      if (!a.target) continue;
      if (!controlled[a.target]) controlled[a.target] = [];
      controlled[a.target].push({ type: a.type, rule: r, enabled: r.enabled !== false });
    }
  }
  return { evalResult: res, controlled, formulaTargets };
}