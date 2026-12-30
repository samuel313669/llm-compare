/* HookFlow pure execution helpers (browser + Node) */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HookFlowEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function getPath(obj, path) {
    if (!path) return obj;
    return String(path).split('.').reduce((a, k) => (a == null ? undefined : a[k]), obj);
  }

  function setPath(obj, path, value) {
    const parts = String(path).split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (typeof cur[parts[i]] !== 'object' || cur[parts[i]] == null) cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }

  function flatten(obj, prefix, out) {
    out = out || {};
    prefix = prefix || '';
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      const keys = Object.keys(obj);
      if (!keys.length && prefix) out[prefix] = obj;
      keys.forEach(k => flatten(obj[k], prefix ? prefix + '.' + k : k, out));
    } else if (Array.isArray(obj)) {
      obj.forEach((v, i) => flatten(v, prefix + '[' + i + ']', out));
      if (!obj.length && prefix) out[prefix] = [];
    } else if (prefix) out[prefix] = obj;
    return out;
  }

  function compare(left, op, right) {
    const ln = Number(left), rn = Number(right);
    const bothNum = left !== '' && right !== '' && !Number.isNaN(ln) && !Number.isNaN(rn) && String(left).trim() !== '' && !isNaN(ln);
    const a = bothNum ? ln : String(left);
    const b = bothNum ? rn : String(right);
    if (op === '==') return String(left) === String(right) || a === b;
    if (op === '!=') return !(String(left) === String(right) || a === b);
    if (op === '>') return a > b;
    if (op === '>=') return a >= b;
    if (op === '<') return a < b;
    if (op === '<=') return a <= b;
    if (op === 'contains') return String(left).indexOf(String(right)) >= 0;
    return false;
  }

  function applyOp(value, op) {
    if (value == null) return value;
    if (op === 'trim') return String(value).trim();
    if (op === 'upper') return String(value).trim().toUpperCase();
    if (op === 'lower') return String(value).trim().toLowerCase();
    if (op === 'trimLower') return String(value).trim().toLowerCase();
    if (op === 'number') return Number(value);
    return value;
  }

  function matchDiscount(payload, expr) {
    const m = String(expr || '').match(/amount\s*>=\s*(\d+(?:\.\d+)?)/);
    if (!m) return false;
    return Number(payload.amount) >= Number(m[1]);
  }

  function runTransform(payload, config) {
    const out = clone(payload);
    (config.mappings || []).forEach(m => {
      const raw = getPath(payload, m.from);
      setPath(out, m.to, applyOp(raw, m.op));
    });
    const rate = Number(config.discountRate) || 0;
    const discounted = matchDiscount(out, config.discountWhen) ? Number(out.amount) * (1 - rate) : Number(out.amount);
    out.discountRate = matchDiscount(out, config.discountWhen) ? rate : 0;
    out.discountedAmount = Math.round(discounted * 100) / 100;
    out.serialNo = (config.serialPrefix || 'HF') + '-' + Date.now().toString(36).toUpperCase() + '-TST';
    out.cleaned = true;
    return out;
  }

  function runRouter(payload, config) {
    const hits = [];
    (config.rules || []).forEach(r => {
      const left = getPath(payload, r.field);
      if (compare(left, r.op, r.value)) hits.push(r);
    });
    let ports;
    if (config.mode === 'concurrent') ports = hits.length ? hits.map(h => h.port) : [config.fallback || 'default'];
    else ports = [hits.length ? hits[0].port : (config.fallback || 'default')];
    const route = hits[0] ? hits[0].name : '常规通道';
    return { ports, data: { ...payload, route, matchedRules: hits.map(h => h.name) } };
  }

  function runSplit(payload, arrayPath) {
    const arr = getPath(payload, arrayPath || 'items');
    const items = Array.isArray(arr) ? arr : [payload];
    return items.map((item, i) => {
      const child = clone(payload);
      child.lineItem = clone(item);
      child._split = { id: 'sp-test', index: i, total: items.length };
      return child;
    });
  }

  function runAggregate(parts) {
    const items = parts.map(p => clone(p.lineItem || p));
    const totalQty = items.reduce((s, it) => s + Number(it.qty || 1), 0);
    const totalPrice = items.reduce((s, it) => s + Number(it.price || 0) * Number(it.qty || 1), 0);
    const out = clone(parts[0]);
    delete out.lineItem;
    delete out._split;
    out.items = items;
    out.totalQty = totalQty;
    out.totalPrice = Math.round(totalPrice * 100) / 100;
    out.aggregated = true;
    return out;
  }

  function backoffMs(attemptIndex, baseDelayMs) {
    const base = Number(baseDelayMs) || 400;
    if (attemptIndex <= 0) return 0;
    return base * Math.pow(2, attemptIndex - 1);
  }

  function parseCronField(field, min, max) {
    if (field === '*') return null;
    const set = new Set();
    field.split(',').forEach(part => {
      if (part.indexOf('/') >= 0) {
        const [range, stepStr] = part.split('/');
        const step = Number(stepStr);
        let a = min, b = max;
        if (range !== '*') {
          const se = range.split('-');
          a = Number(se[0]); b = se[1] ? Number(se[1]) : max;
        }
        for (let i = a; i <= b; i += step) set.add(i);
      } else if (part.indexOf('-') >= 0) {
        const [a, b] = part.split('-').map(Number);
        for (let i = a; i <= b; i++) set.add(i);
      } else set.add(Number(part));
    });
    return set;
  }

  function cronMatch(expr, date) {
    const parts = String(expr || '').trim().split(/\s+/);
    if (parts.length !== 5) return false;
    const checks = [
      [parts[0], date.getMinutes(), 0, 59],
      [parts[1], date.getHours(), 0, 23],
      [parts[2], date.getDate(), 1, 31],
      [parts[3], date.getMonth() + 1, 1, 12],
      [parts[4], date.getDay(), 0, 6]
    ];
    return checks.every(([field, value, min, max]) => {
      const set = parseCronField(field, min, max);
      return !set || set.has(value);
    });
  }

  function shouldActionFail(faultMode, attempt) {
    if (faultMode === 'always') return true;
    if (faultMode === 'flaky' && attempt <= 2) return true;
    return false;
  }

  return {
    clone, getPath, setPath, flatten, compare, applyOp, matchDiscount,
    runTransform, runRouter, runSplit, runAggregate, backoffMs, cronMatch,
    shouldActionFail
  };
});