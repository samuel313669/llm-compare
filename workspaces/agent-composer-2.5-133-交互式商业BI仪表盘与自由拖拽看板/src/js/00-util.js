/* DataDeck BI · 00-util.js
 * Deterministic helpers, formatters, date utils, DOM, download.
 * Attaches to window.DD. No ES modules.
 */
(function (root) {
  'use strict';

  var DD = root.DD = root.DD || {};

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashSeed(str) {
    var s = String(str == null ? '' : str);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function clamp(x, min, max) {
    x = Number(x);
    if (x < min) return min;
    if (x > max) return max;
    return x;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function sum(arr, fn) {
    if (!arr || !arr.length) return 0;
    var s = 0;
    for (var i = 0; i < arr.length; i++) {
      var v = fn ? fn(arr[i], i) : arr[i];
      v = Number(v);
      if (!isFinite(v)) continue;
      s += v;
    }
    return s;
  }

  function avg(arr, fn) {
    if (!arr || !arr.length) return 0;
    var s = 0;
    var n = 0;
    for (var i = 0; i < arr.length; i++) {
      var v = fn ? fn(arr[i], i) : arr[i];
      v = Number(v);
      if (!isFinite(v)) continue;
      s += v;
      n += 1;
    }
    return n ? s / n : 0;
  }

  function uniq(arr, fn) {
    var out = [];
    var seen = {};
    if (!arr) return out;
    for (var i = 0; i < arr.length; i++) {
      var key = fn ? fn(arr[i], i) : arr[i];
      var sk = key === null ? 'n:' : typeof key + ':' + String(key);
      if (seen[sk]) continue;
      seen[sk] = 1;
      out.push(arr[i]);
    }
    return out;
  }

  function groupBy(arr, fn) {
    var map = {};
    if (!arr) return map;
    for (var i = 0; i < arr.length; i++) {
      var key = fn ? fn(arr[i], i) : arr[i];
      var k = String(key);
      if (!map[k]) map[k] = [];
      map[k].push(arr[i]);
    }
    return map;
  }

  function groupThousands(intPart) {
    var s = String(intPart);
    var sign = '';
    if (s.charAt(0) === '-') {
      sign = '-';
      s = s.slice(1);
    }
    var out = '';
    var c = 0;
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out;
      c += 1;
      if (c === 3 && i > 0) {
        out = ',' + out;
        c = 0;
      }
    }
    return sign + out;
  }

  function fmtNum(n, digits) {
    n = Number(n);
    if (!isFinite(n)) return '—';
    if (digits == null) digits = 2;
    var neg = n < 0;
    var abs = Math.abs(n);
    var fixed = abs.toFixed(digits);
    var parts = fixed.split('.');
    var body = groupThousands(parts[0]) + (digits > 0 ? '.' + parts[1] : '');
    return (neg ? '-' : '') + body;
  }

  function fmtInt(n) {
    n = Number(n);
    if (!isFinite(n)) return '—';
    return groupThousands(Math.round(n));
  }

  function currencySymbol(currency) {
    var c = String(currency == null ? 'USD' : currency).toUpperCase();
    if (c === 'CNY' || c === 'RMB' || c === '¥' || c === 'CNH') return '¥';
    if (c === 'EUR' || c === '€') return '€';
    if (c === 'GBP' || c === '£') return '£';
    return '$';
  }

  function fmtCur(n, currency, digits) {
    n = Number(n);
    if (!isFinite(n)) return '—';
    if (digits == null) digits = Math.abs(n) >= 1000 ? 0 : 2;
    var sym = currencySymbol(currency);
    var neg = n < 0;
    var body = fmtNum(Math.abs(n), digits);
    return (neg ? '-' : '') + sym + body;
  }

  function fmtPct(n, digits) {
    n = Number(n);
    if (!isFinite(n)) return '—';
    if (digits == null) digits = 1;
    return (n * 100).toFixed(digits) + '%';
  }

  function fmtDelta(n, digits) {
    n = Number(n);
    if (!isFinite(n)) return '—';
    if (digits == null) digits = 1;
    var pct = n * 100;
    var sign = pct > 0 ? '+' : '';
    return sign + pct.toFixed(digits) + '%';
  }

  function pad2(n) {
    n = Number(n);
    return (n < 10 ? '0' : '') + n;
  }

  function utcDate(y, m, d) {
    return new Date(Date.UTC(y, m, d));
  }

  function parseDate(value) {
    if (value == null || value === '') return null;
    if (value instanceof Date) {
      if (isNaN(value.getTime())) return null;
      return utcDate(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
    }
    if (typeof value === 'number' && isFinite(value)) {
      var dn = new Date(value);
      if (isNaN(dn.getTime())) return null;
      return utcDate(dn.getUTCFullYear(), dn.getUTCMonth(), dn.getUTCDate());
    }
    var s = String(value).trim();
    var m;
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return utcDate(+m[1], +m[2] - 1, +m[3]);
    m = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/);
    if (m) return utcDate(+m[1], +m[2] - 1, +m[3]);
    m = s.match(/^(\d{4})-(\d{2})$/);
    if (m) return utcDate(+m[1], +m[2] - 1, 1);
    m = s.match(/^(\d{4})Q([1-4])$/i);
    if (m) return utcDate(+m[1], (+m[2] - 1) * 3, 1);
    m = s.match(/^(\d{4})-Q([1-4])$/i);
    if (m) return utcDate(+m[1], (+m[2] - 1) * 3, 1);
    var parsed = new Date(s);
    if (!isNaN(parsed.getTime())) {
      return utcDate(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
    }
    return null;
  }

  function isoDate(value) {
    var d = parseDate(value);
    if (!d) return '';
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }

  function addDays(value, days) {
    var d = parseDate(value);
    if (!d) return null;
    return utcDate(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + Number(days || 0));
  }

  function weekKey(value) {
    var d = parseDate(value);
    if (!d) return '';
    var tmp = utcDate(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    var day = tmp.getUTCDay() || 7;
    tmp.setUTCDate(tmp.getUTCDate() + 4 - day);
    var yearStart = utcDate(tmp.getUTCFullYear(), 0, 1);
    var week = Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7);
    return tmp.getUTCFullYear() + '-W' + pad2(week);
  }

  function monthKey(value) {
    if (typeof value === 'string') {
      var s = value.trim();
      if (/^\d{4}-\d{2}$/.test(s)) return s;
      if (/^\d{4}Q[1-4]$/i.test(s)) {
        var q = parseQuarter(s);
        return q ? q.year + '-' + pad2((q.quarter - 1) * 3 + 1) : '';
      }
    }
    var d = parseDate(value);
    if (!d) return '';
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1);
  }

  function parseQuarter(value) {
    if (value == null || value === '') return null;
    if (typeof value === 'object' && value.year && value.quarter) {
      return { year: value.year, quarter: value.quarter };
    }
    var s = String(value).trim();
    var m = s.match(/^(\d{4})-?Q([1-4])$/i);
    if (m) return { year: +m[1], quarter: +m[2] };
    var d = parseDate(value);
    if (!d) return null;
    return {
      year: d.getUTCFullYear(),
      quarter: Math.floor(d.getUTCMonth() / 3) + 1
    };
  }

  function quarterKey(value) {
    var q = parseQuarter(value);
    if (!q) return '';
    return q.year + 'Q' + q.quarter;
  }

  function addQuarters(value, n) {
    var q = parseQuarter(value);
    if (!q) return '';
    var idx = q.year * 4 + (q.quarter - 1) + Number(n || 0);
    var year = Math.floor(idx / 4);
    var quarter = (idx % 4 + 4) % 4 + 1;
    if (idx < 0 && (idx % 4) !== 0) {
      year = Math.floor(idx / 4);
    }
    return year + 'Q' + quarter;
  }

  function quarterStart(value) {
    var q = parseQuarter(value);
    if (!q) return null;
    return utcDate(q.year, (q.quarter - 1) * 3, 1);
  }

  function quarterEnd(value) {
    var q = parseQuarter(value);
    if (!q) return null;
    return utcDate(q.year, q.quarter * 3, 0);
  }

  function quarterIndex(value) {
    var q = parseQuarter(value);
    if (!q) return 0;
    return q.year * 4 + q.quarter;
  }

  function downloadText(filename, text, mime) {
    mime = mime || 'text/plain;charset=utf-8';
    var blob = new Blob([text == null ? '' : String(text)], { type: mime });
    var url = URL.createObjectURL(blob);
    var doc = root.document;
    if (!doc) {
      URL.revokeObjectURL(url);
      return url;
    }
    var a = doc.createElement('a');
    a.href = url;
    a.download = filename || 'download.txt';
    a.style.display = 'none';
    doc.body.appendChild(a);
    a.click();
    doc.body.removeChild(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1500);
    return url;
  }

  function qs(sel, rootEl) {
    var scope = rootEl || root.document;
    if (!scope || !scope.querySelector) return null;
    return scope.querySelector(sel);
  }

  function qsa(sel, rootEl) {
    var scope = rootEl || root.document;
    if (!scope || !scope.querySelectorAll) return [];
    return Array.prototype.slice.call(scope.querySelectorAll(sel));
  }

  function el(tag, attrs, children) {
    var doc = root.document;
    if (!doc) return null;
    var node = doc.createElement(tag);
    if (attrs) {
      if (typeof attrs === 'string') {
        node.className = attrs;
      } else {
        Object.keys(attrs).forEach(function (k) {
          var v = attrs[k];
          if (v == null || v === false) return;
          if (k === 'class' || k === 'className') node.className = v;
          else if (k === 'style' && typeof v === 'object') {
            Object.keys(v).forEach(function (sk) {
              node.style[sk] = v[sk];
            });
          } else if (k === 'dataset' && typeof v === 'object') {
            Object.keys(v).forEach(function (dk) {
              node.dataset[dk] = v[dk];
            });
          } else if (k.slice(0, 2) === 'on' && typeof v === 'function') {
            node.addEventListener(k.slice(2).toLowerCase(), v);
          } else if (k === 'html') {
            node.innerHTML = v;
          } else if (k === 'text') {
            node.textContent = v;
          } else if (v === true) {
            node.setAttribute(k, '');
          } else {
            node.setAttribute(k, v);
          }
        });
      }
    }
    appendChildren(node, children);
    return node;
  }

  function appendChildren(node, children) {
    if (children == null) return;
    if (Array.isArray(children)) {
      for (var i = 0; i < children.length; i++) appendChildren(node, children[i]);
      return;
    }
    if (typeof children === 'string' || typeof children === 'number') {
      node.appendChild(root.document.createTextNode(String(children)));
      return;
    }
    if (children && children.nodeType) node.appendChild(children);
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  DD.mulberry32 = mulberry32;
  DD.hashSeed = hashSeed;
  DD.clamp = clamp;
  DD.lerp = lerp;
  DD.sum = sum;
  DD.avg = avg;
  DD.uniq = uniq;
  DD.groupBy = groupBy;
  DD.fmtNum = fmtNum;
  DD.fmtInt = fmtInt;
  DD.fmtCur = fmtCur;
  DD.fmtPct = fmtPct;
  DD.fmtDelta = fmtDelta;
  DD.parseDate = parseDate;
  DD.isoDate = isoDate;
  DD.addDays = addDays;
  DD.weekKey = weekKey;
  DD.monthKey = monthKey;
  DD.parseQuarter = parseQuarter;
  DD.quarterKey = quarterKey;
  DD.addQuarters = addQuarters;
  DD.quarterStart = quarterStart;
  DD.quarterEnd = quarterEnd;
  DD.quarterIndex = quarterIndex;
  DD.downloadText = downloadText;
  DD.qs = qs;
  DD.qsa = qsa;
  DD.el = el;
  DD.esc = esc;
  DD.pad2 = pad2;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
