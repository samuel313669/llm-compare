/*
 * Bar Chart Race Studio — Core (pure logic, no DOM)
 * -------------------------------------------------
 * Data materialisation (PCHIP anchor curves), CSV parsing, timeline sampling,
 * ranking, value formatting and axis helpers. Shared by the browser app and
 * the Node test-suite.
 */
(function (root) {
  'use strict';

  /* ============================================================
   * 1. Math, easing & number helpers
   * ============================================================ */

  var clamp = function (v, lo, hi) { return Math.min(hi, Math.max(lo, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };

  function easeInOutCubic(t) {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutCubic(t) {
    t = clamp(t, 0, 1);
    return 1 - Math.pow(1 - t, 3);
  }

  function smoothstep(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  }

  /** Round a raw step up to a human friendly 1 / 2 / 2.5 / 5 / 10 × 10^n value. */
  function niceStep(raw) {
    if (!(raw > 0) || !isFinite(raw)) return 1;
    var exp = Math.floor(Math.log10(raw));
    var f = raw / Math.pow(10, exp);
    var nf;
    if (f <= 1) nf = 1;
    else if (f <= 2) nf = 2;
    else if (f <= 2.5) nf = 2.5;
    else if (f <= 5) nf = 5;
    else nf = 10;
    return nf * Math.pow(10, exp);
  }

  /**
   * Smallest "nice" ceiling >= value * headroom. Uses a fine ladder
   * (1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10) so the animated axis only
   * re-targets at gently spaced thresholds.
   */
  function niceCeil(value, headroom) {
    if (headroom === undefined) headroom = 1.06;
    if (!(value > 0) || !isFinite(value)) return 1;
    var target = value * headroom;
    var exp = Math.floor(Math.log10(target));
    var f = target / Math.pow(10, exp);
    var ladder = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    var nf = 10;
    for (var i = 0; i < ladder.length; i++) {
      if (f <= ladder[i] + 1e-12) { nf = ladder[i]; break; }
    }
    return nf * Math.pow(10, exp);
  }

  function roundTo(value, decimals) {
    var p = Math.pow(10, decimals || 0);
    return Math.round((value + Number.EPSILON) * p) / p;
  }

  /* ============================================================
   * 2. PCHIP (monotone cubic Hermite) — turns curated anchor
   *    points into realistic, non-overshooting yearly series.
   * ============================================================ */

  function pchipCurve(anchors) {
    if (!anchors || !anchors.length) return function () { return 0; };
    var sorted = anchors.slice().sort(function (a, b) { return a[0] - b[0]; });
    var n = sorted.length;
    var xs = sorted.map(function (a) { return a[0]; });
    var ys = sorted.map(function (a) { return a[1]; });
    if (n === 1) return function () { return ys[0]; };

    var h = [], d = [];
    for (var i = 0; i < n - 1; i++) {
      h[i] = xs[i + 1] - xs[i];
      d[i] = (ys[i + 1] - ys[i]) / h[i];
    }
    var m = new Array(n).fill(0);
    if (n === 2) {
      m[0] = d[0];
      m[1] = d[0];
    } else {
      for (var k = 1; k < n - 1; k++) {
        if (d[k - 1] * d[k] <= 0) {
          m[k] = 0;
        } else {
          var w1 = 2 * h[k] + h[k - 1];
          var w2 = h[k] + 2 * h[k - 1];
          m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k]);
        }
      }
      m[0] = endpointSlope(h[0], h[1], d[0], d[1]);
      m[n - 1] = endpointSlope(h[n - 2], h[n - 3], d[n - 2], d[n - 3]);
    }

    function endpointSlope(h0, h1, d0, d1) {
      var s = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
      if (s * d0 <= 0) return 0;
      if (d0 * d1 <= 0 && Math.abs(s) > 3 * Math.abs(d0)) return 3 * d0;
      return s;
    }

    return function evaluate(x) {
      if (x <= xs[0]) return ys[0];
      if (x >= xs[n - 1]) return ys[n - 1];
      var lo = 0, hi = n - 1;
      while (hi - lo > 1) {
        var mid = (lo + hi) >> 1;
        if (xs[mid] <= x) lo = mid; else hi = mid;
      }
      var t = (x - xs[lo]) / h[lo];
      var t2 = t * t, t3 = t2 * t;
      var h00 = 2 * t3 - 3 * t2 + 1;
      var h10 = t3 - 2 * t2 + t;
      var h01 = -2 * t3 + 3 * t2;
      var h11 = t3 - t2;
      return h00 * ys[lo] + h10 * h[lo] * m[lo] + h01 * ys[lo + 1] + h11 * h[lo] * m[lo + 1];
    };
  }

  /* ============================================================
   * 3. Dataset materialisation
   * ============================================================ */

  function normalizeAnchors(anchors, startYear, endYear) {
    var list = (anchors || []).slice().sort(function (a, b) { return a[0] - b[0]; });
    if (!list.length) return [[startYear, 0], [endYear, 0]];
    if (list[0][0] > startYear) list.unshift([startYear, 0]);
    if (list[0][0] < startYear) {
      // If the first anchor is before the window, evaluate the curve later; keep as is.
    }
    if (list[list.length - 1][0] < endYear) list.push([endYear, list[list.length - 1][1]]);
    return list;
  }

  /**
   * Turn a raw dataset definition (with anchor curves) into a dense yearly
   * matrix:
   *   dataset.years  : [1995, 1996, ...]
   *   dataset.values : values[yearIndex][itemIndex]
   */
  function materializeDataset(def) {
    var startYear = def.startYear;
    var endYear = def.endYear;
    var years = [];
    for (var y = startYear; y <= endYear; y++) years.push(y);
    var items = def.items.map(function (it, idx) {
      return {
        id: it.id,
        name: it.name,
        badge: it.badge || autoBadge(it.name),
        categoryId: it.categoryId || it.category || 'default',
        hint: it.hint || ''
      };
    });
    var decimals = def.decimals === undefined ? 1 : def.decimals;
    var values = years.map(function () { return new Array(items.length).fill(0); });

    items.forEach(function (item, ii) {
      var anchors = normalizeAnchors(def.series[item.id], startYear, endYear);
      var curve = pchipCurve(anchors);
      for (var yi = 0; yi < years.length; yi++) {
        var v = curve(years[yi]);
        if (!isFinite(v) || v < 0) v = 0;
        values[yi][ii] = roundTo(v, decimals);
      }
    });

    var categories = [];
    var seen = {};
    items.forEach(function (item) {
      if (!seen[item.categoryId]) {
        seen[item.categoryId] = true;
        var label = (def.categories && def.categories[item.categoryId]) || item.categoryId;
        categories.push({ id: item.categoryId, label: label });
      }
    });

    var events = {};
    Object.keys(def.events || {}).forEach(function (k) {
      events[String(k)] = def.events[k];
    });

    return {
      id: def.id,
      title: def.title,
      subtitle: def.subtitle,
      metricLabel: def.metricLabel || '数值',
      unit: def.unit || '',
      decimals: decimals,
      format: Object.assign({ kind: 'number', prefix: '', suffix: '', decimals: decimals }, def.format || {}),
      startYear: startYear,
      endYear: endYear,
      years: years,
      items: items,
      categories: categories,
      values: values,
      events: events,
      isCustom: !!def.isCustom
    };
  }

  /* ============================================================
   * 4. Timeline sampling, rankings, history
   * ============================================================ */

  function locateSegment(years, t) {
    var n = years.length;
    if (n === 1) return { i0: 0, i1: 0, y0: years[0], y1: years[0], p: 0 };
    if (t <= years[0]) return { i0: 0, i1: 0, y0: years[0], y1: years[0], p: 0 };
    if (t >= years[n - 1]) return { i0: n - 1, i1: n - 1, y0: years[n - 1], y1: years[n - 1], p: 0 };
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) {
      var mid = (lo + hi) >> 1;
      if (years[mid] <= t) lo = mid; else hi = mid;
    }
    var span = years[hi] - years[lo];
    var p = span > 0 ? (t - years[lo]) / span : 0;
    return { i0: lo, i1: hi, y0: years[lo], y1: years[hi], p: clamp(p, 0, 1) };
  }

  /**
   * Sample the interpolated value of every item at continuous time t.
   * Values ease with cubic in-out inside each keyframe interval so bar
   * lengths never jump; `easing:false` gives raw linear interpolation.
   */
  function sampleValues(dataset, t, easing) {
    var years = dataset.years;
    var values = dataset.values;
    if (years.length === 1) return values[0].slice();
    var seg = locateSegment(years, t);
    if (seg.i0 === seg.i1) return values[seg.i0].slice();
    var p = easing === false ? seg.p : easeInOutCubic(seg.p);
    var a = values[seg.i0];
    var b = values[seg.i1];
    var out = new Array(a.length);
    for (var i = 0; i < a.length; i++) out[i] = lerp(a[i], b[i], p);
    return out;
  }

  /** Rank active (positive) items for a value row. 1-based, 0 = inactive. */
  function rankValues(values) {
    var order = [];
    for (var i = 0; i < values.length; i++) {
      if (values[i] > 0) order.push(i);
    }
    order.sort(function (a, b) {
      var diff = values[b] - values[a];
      if (Math.abs(diff) > 1e-9) return diff;
      return a - b;
    });
    var ranks = new Array(values.length).fill(0);
    for (var k = 0; k < order.length; k++) ranks[order[k]] = k + 1;
    return { order: order, ranks: ranks };
  }

  /** Full-year history for one item (used by the focus line chart). */
  function buildHistory(dataset, itemIndex) {
    var out = [];
    for (var yi = 0; yi < dataset.years.length; yi++) {
      var row = dataset.values[yi];
      var r = rankValues(row);
      out.push({
        year: dataset.years[yi],
        value: row[itemIndex],
        rank: r.ranks[itemIndex] || 0,
        active: row[itemIndex] > 0,
        totalActive: r.order.length
      });
    }
    return out;
  }

  function getLeader(dataset, t) {
    var vals = sampleValues(dataset, t, false);
    var r = rankValues(vals);
    if (!r.order.length) return null;
    var idx = r.order[0];
    return { index: idx, item: dataset.items[idx], value: vals[idx], rank: 1 };
  }

  /* ============================================================
   * 5. Formatting
   * ============================================================ */

  function addThousands(str) {
    var parts = String(str).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  function formatValue(value, format) {
    format = format || {};
    if (!isFinite(value)) value = 0;
    if (format.kind === 'marketcap') {
      if (Math.abs(value) >= 999.995) return '$' + (value / 1000).toFixed(2) + 'T';
      return '$' + Math.round(value).toLocaleString('en-US') + 'B';
    }
    var d = format.decimals === undefined ? (format.decimals === 0 ? 0 : 1) : format.decimals;
    var s = Number(value).toFixed(d);
    if (format.thousands !== false) s = addThousands(s);
    return (format.prefix || '') + s + (format.suffix || '');
  }

  function formatAxisTick(value, format, step) {
    format = format || {};
    if (Math.abs(value) < 1e-9) {
      if (format.kind === 'marketcap') return '$0';
      return (format.prefix || '') + '0' + (format.suffix || '');
    }
    if (format.kind === 'marketcap') {
      if (Math.abs(value) >= 1000) {
        var t = value / 1000;
        var dec = 0;
        if (step && step < 1000) dec = 2; else if (Math.abs(t - Math.round(t)) > 1e-9) dec = 1;
        var txt = t.toFixed(dec).replace(/\.?0+$/, '');
        return '$' + txt + 'T';
      }
      return '$' + Math.round(value).toLocaleString('en-US') + 'B';
    }
    var decimals = 0;
    if (step !== undefined) {
      if (step >= 10) decimals = 0;
      else if (step >= 1) decimals = Math.abs(step - Math.round(step)) > 1e-9 ? 1 : 0;
      else if (step >= 0.1) decimals = 1;
      else decimals = 2;
    }
    var out = value.toFixed(decimals);
    if (format.thousands !== false) out = addThousands(out);
    return (format.prefix || '') + out + (format.suffix || '');
  }

  function formatPercent(value) {
    return Math.round(clamp(value, 0, 1) * 100) + '%';
  }

  /* ============================================================
   * 6. CSV parsing & custom dataset import
   * ============================================================ */

  var SAMPLE_CSV = [
    '# title: 全球新能源车企交付量',
    '# unit: 千辆',
    'year,item,value,category',
    '2018,Tesla,245,全球巨头',
    '2018,BYD,227,全球巨头',
    '2018,Volkswagen,40,传统转型',
    '2018,BMW,140,传统转型',
    '2018,NIO,11,中国新势力',
    '2019,Tesla,368,全球巨头',
    '2019,BYD,229,全球巨头',
    '2019,Volkswagen,80,传统转型',
    '2019,BMW,145,传统转型',
    '2019,NIO,21,中国新势力',
    '2020,Tesla,499,全球巨头',
    '2020,BYD,179,全球巨头',
    '2020,Volkswagen,230,传统转型',
    '2020,BMW,192,传统转型',
    '2020,NIO,44,中国新势力',
    '2020,Li Auto,33,中国新势力',
    '2021,Tesla,936,全球巨头',
    '2021,BYD,594,全球巨头',
    '2021,Volkswagen,452,传统转型',
    '2021,BMW,328,传统转型',
    '2021,NIO,91,中国新势力',
    '2021,Li Auto,90,中国新势力',
    '2022,Tesla,1314,全球巨头',
    '2022,BYD,1863,全球巨头',
    '2022,Volkswagen,572,传统转型',
    '2022,BMW,433,传统转型',
    '2022,NIO,122,中国新势力',
    '2022,Li Auto,133,中国新势力',
    '2023,Tesla,1810,全球巨头',
    '2023,BYD,3024,全球巨头',
    '2023,Volkswagen,771,传统转型',
    '2023,BMW,526,传统转型',
    '2023,NIO,160,中国新势力',
    '2023,Li Auto,376,中国新势力',
    '2024,Tesla,1789,全球巨头',
    '2024,BYD,4272,全球巨头',
    '2024,Volkswagen,903,传统转型',
    '2024,BMW,590,传统转型',
    '2024,NIO,222,中国新势力',
    '2024,Li Auto,500,中国新势力',
    '2025,Tesla,1900,全球巨头',
    '2025,BYD,4600,全球巨头',
    '2025,Volkswagen,1100,传统转型',
    '2025,BMW,700,传统转型',
    '2025,NIO,300,中国新势力',
    '2025,Li Auto,650,中国新势力'
  ].join('\n');

  var HEADER_ALIASES = {
    year: ['year', '年份', '年度', '年', 'time', 'date', '时间', '日期', 'period'],
    item: ['item', 'name', 'label', 'entity', '项目', '名称', '条目', '实体', '公司', '语言', '品牌'],
    value: ['value', 'amount', 'score', 'count', '数值', '值', '数据', '数量'],
    category: ['category', 'group', '类别', '分类', '大类', '分组'],
    event: ['event', 'milestone', 'note', '事件', '里程碑', '备注', '说明']
  };

  function normalizeHeaderToken(s) {
    return String(s || '').trim().toLowerCase().replace(/[\s_\-]+/g, '');
  }

  function headerKind(cell) {
    var token = normalizeHeaderToken(cell);
    if (!token) return null;
    var kinds = Object.keys(HEADER_ALIASES);
    for (var k = 0; k < kinds.length; k++) {
      var kind = kinds[k];
      if (HEADER_ALIASES[kind].indexOf(token) !== -1) return kind;
    }
    return null;
  }

  function detectDelimiter(lines) {
    var sample = lines.find(function (l) { return l.trim() && !/^\s*#/.test(l); }) || '';
    var candidates = [',', '\t', ';', '|'];
    var best = ',', bestCount = 0;
    candidates.forEach(function (d) {
      var count = 0, inQ = false;
      for (var i = 0; i < sample.length; i++) {
        var ch = sample[i];
        if (ch === '"') inQ = !inQ;
        else if (ch === d && !inQ) count++;
      }
      if (count > bestCount) { bestCount = count; best = d; }
    });
    return best;
  }

  /**
   * Character-level delimited row parser. Supports quoted fields, escaped "" ,
   * newlines inside quotes, CRLF, BOM, and leading # comment/metadata lines.
   */
  function parseDelimited(text, delim) {
    var s = text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;
    var rows = [];
    var comments = [];
    var cells = [];
    var cell = '';
    var inQuotes = false;
    var line = 1;
    var rowLine = 1;
    var atRowStart = true;
    var i = 0;
    var n = s.length;

    function finishCell() {
      cells.push(cell.trim());
      cell = '';
    }
    function finishRow() {
      finishCell();
      var nonEmpty = cells.some(function (c) { return c !== ''; });
      if (nonEmpty) rows.push({ cells: cells.slice(), line: rowLine });
      cells = [];
      atRowStart = true;
    }

    while (i < n) {
      var ch = s[i];
      // Comment line at the beginning of a row (only outside quotes)
      if (!inQuotes && atRowStart && cells.length === 0 && cell === '' && ch === '#') {
        var end = s.indexOf('\n', i);
        if (end === -1) end = n;
        var ctext = s.slice(i, end).replace(/\r$/, '');
        comments.push({ text: ctext.replace(/^#\s*/, ''), line: line });
        i = end + 1;
        line++;
        rowLine = line;
        continue;
      }
      if (inQuotes) {
        if (ch === '"') {
          if (s[i + 1] === '"') { cell += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        if (ch === '\n') line++;
        cell += ch; i++; continue;
      }
      if (ch === '"') {
        var restOfCell = cell.trim();
        if (restOfCell === '') { cell = ''; inQuotes = true; i++; continue; }
        cell += ch; i++; continue;
      }
      if (ch === delim) {
        finishCell();
        atRowStart = false;
        i++; continue;
      }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') {
        finishRow();
        line++;
        rowLine = line;
        i++; continue;
      }
      if (atRowStart) rowLine = line;
      atRowStart = false;
      cell += ch;
      i++;
    }
    if (cell !== '' || cells.length > 0) finishRow();
    return { rows: rows, comments: comments };
  }

  function parseMetadata(comments) {
    var meta = {};
    comments.forEach(function (c) {
      var idx = c.text.indexOf(':');
      if (idx === -1) return;
      var key = normalizeHeaderToken(c.text.slice(0, idx));
      var val = c.text.slice(idx + 1).trim();
      if (!key || !val) return;
      if (key === 'title' || key === '标题' || key === 'name') meta.title = val;
      else if (key === 'unit' || key === '单位') meta.unit = val;
      else if (key === 'prefix' || key === '前缀') meta.prefix = val;
      else if (key === 'suffix' || key === '后缀') meta.suffix = val;
      else if (key === 'decimals' || key === '小数位') {
        var d = parseInt(val, 10);
        if (isFinite(d) && d >= 0 && d <= 4) meta.decimals = d;
      }
    });
    return meta;
  }

  function parseYearCell(raw) {
    var s = String(raw || '').trim();
    if (!s) return null;
    var m = s.match(/^(\d{4})(?:\s*年)?(?:(?:[-\/.]\d{1,2})(?:[-\/.]\d{1,2})?)?$/);
    if (!m) return null;
    var y = parseInt(m[1], 10);
    if (y < 1000 || y > 3000) return null;
    return y;
  }

  function parseNumberCell(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw).trim();
    if (!s) return null;
    // Parenthesised numbers are negative in accounting notation.
    if (/^\(.*\)$/.test(s)) return NaN;
    s = s.replace(/[,\s_]/g, '').replace(/^[$¥€£]/, '').replace(/%$/, '');
    if (s === '' || s === '-' || s === '+') return null;
    if (!/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s)) return NaN;
    return Number(s);
  }

  function slugify(str, fallback) {
    var s = String(str || '').trim().toLowerCase()
      .replace(/[^\w\u4e00-\u9fff]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return s || fallback;
  }

  function autoBadge(name) {
    var s = String(name || '').trim();
    if (!s) return '?';
    var cjk = s.match(/[\u4e00-\u9fff]/);
    if (cjk) return s.replace(/\s+/g, '').slice(0, 2);
    var tokens = s.split(/[\s\-_./]+/).filter(Boolean);
    if (tokens.length >= 2) {
      return (tokens[0][0] + tokens[1][0]).toUpperCase();
    }
    var word = tokens[0] || s;
    return word.slice(0, 2).charAt(0).toUpperCase() + word.slice(1, 2).toLowerCase();
  }

  /** Fill gaps for a sparse known-year map: interpolate between known years,
   *  carry forward after the last known year, zero before the first. */
  function fillSparse(knownByYear, years) {
    var knownYears = Object.keys(knownByYear).map(Number).filter(function (y) {
      return isFinite(y) && knownByYear[y] !== null && knownByYear[y] !== undefined;
    }).sort(function (a, b) { return a - b; });
    var out = {};
    if (!knownYears.length) {
      years.forEach(function (y) { out[y] = 0; });
      return out;
    }
    years.forEach(function (y) {
      if (knownByYear[y] !== undefined && knownByYear[y] !== null) { out[y] = knownByYear[y]; return; }
      if (y < knownYears[0]) { out[y] = 0; return; }
      if (y > knownYears[knownYears.length - 1]) { out[y] = knownByYear[knownYears[knownYears.length - 1]]; return; }
      var prev = knownYears[0], next = knownYears[knownYears.length - 1];
      for (var i = 0; i < knownYears.length; i++) {
        if (knownYears[i] < y) prev = knownYears[i];
        if (knownYears[i] > y) { next = knownYears[i]; break; }
      }
      var t = (y - prev) / (next - prev);
      out[y] = lerp(knownByYear[prev], knownByYear[next], t);
    });
    return out;
  }

  function validateYearRange(years, errors) {
    if (years.length < 2) {
      errors.push('至少需要 2 个不同年份，才能生成时间轴动画');
      return false;
    }
    if (years.length > 200) {
      errors.push('年份数量过多（最多支持 200 个年份）');
      return false;
    }
    return true;
  }

  /**
   * Parse user supplied CSV (long: year,item,value[,category][,event];
   * or wide: year,ItemA,ItemB,...) into a materialised dataset.
   * Returns { ok:true, dataset, warnings } or { ok:false, errors }.
   */
  function parseCSV(textRaw) {
    var errors = [];
    var warnings = [];
    var text = String(textRaw || '');
    if (!text.trim()) return { ok: false, errors: ['请粘贴 CSV 文本或选择 CSV 文件'] };

    var delim = detectDelimiter(text.split(/\r?\n/));
    var parsed = parseDelimited(text, delim);
    var meta = parseMetadata(parsed.comments);
    var rows = parsed.rows;
    if (!rows.length) return { ok: false, errors: ['未找到有效的 CSV 数据行'] };

    var headerRow = rows[0];
    var header = headerRow.cells.slice();
    // Drop trailing empty header cells (common trailing-comma artefact)
    while (header.length > 1 && header[header.length - 1] === '') header.pop();

    var yearIdx = -1, itemIdx = -1, valueIdx = -1, categoryIdx = -1, eventIdx = -1;
    var wideMode = false;

    if (header[0] === '' && header.length > 1) {
      // Header like ",Alpha,Beta" — first (unnamed) column is the year.
      yearIdx = 0;
      wideMode = true;
    } else {
      header.forEach(function (h, idx) {
        var kind = headerKind(h);
        if (kind === 'year' && yearIdx === -1) yearIdx = idx;
        else if (kind === 'item' && itemIdx === -1) itemIdx = idx;
        else if (kind === 'value' && valueIdx === -1) valueIdx = idx;
        else if (kind === 'category' && categoryIdx === -1) categoryIdx = idx;
        else if (kind === 'event' && eventIdx === -1) eventIdx = idx;
      });
      if (yearIdx === -1) {
        errors.push('未识别到年份列：请将表头命名为 “year” 或 “年份”');
      } else if (itemIdx !== -1 && valueIdx !== -1) {
        wideMode = false;
      } else if (itemIdx === -1 && valueIdx === -1) {
        wideMode = true;
      } else {
        errors.push('长表格式需要同时包含 “item（项目/名称）” 与 “value（数值）” 两列；宽表格式则只需年份列 + 若干数据列');
      }
    }
    if (errors.length) return { ok: false, errors: errors };

    var dataRows = rows.slice(1);
    if (!dataRows.length) return { ok: false, errors: ['CSV 中只有表头，没有数据行'] };

    var items = [];
    var itemIndexById = {};
    var known = [];        // per item: {year: value}
    var categories = [];   // per item: category label
    var events = {};
    var valueLine = [];

    function ensureItem(name, category, badge) {
      var key = name;
      if (itemIndexById[key] === undefined) {
        itemIndexById[key] = items.length;
        items.push({ id: 'item-' + (items.length + 1), name: name, badge: badge || autoBadge(name) });
        known.push({});
        categories.push(category || '');
      } else if (category && !categories[itemIndexById[key]]) {
        categories[itemIndexById[key]] = category;
      }
      return itemIndexById[key];
    }

    if (!wideMode) {
      dataRows.forEach(function (row) {
        var cells = row.cells;
        var ln = row.line;
        if (cells.length <= Math.max(yearIdx, itemIdx, valueIdx)) {
          if (errors.length < 5) errors.push('第 ' + ln + ' 行：列数不足，应为至少 ' + (Math.max(yearIdx, itemIdx, valueIdx) + 1) + ' 列');
          return;
        }
        var year = parseYearCell(cells[yearIdx]);
        if (year === null) {
          if (errors.length < 5) errors.push('第 ' + ln + ' 行：年份 “' + String(cells[yearIdx] || '').trim() + '” 无效（需为四位年份，如 2024）');
          return;
        }
        var name = String(cells[itemIdx] || '').trim();
        if (!name) {
          if (errors.length < 5) errors.push('第 ' + ln + ' 行：项目名称不能为空');
          return;
        }
        var num = parseNumberCell(cells[valueIdx]);
        if (num === null) {
          if (errors.length < 5) errors.push('第 ' + ln + ' 行：数值不能为空');
          return;
        }
        if (isNaN(num) || !isFinite(num)) {
          if (errors.length < 5) errors.push('第 ' + ln + ' 行：数值 “' + String(cells[valueIdx] || '').trim() + '” 不是有效数字');
          return;
        }
        if (num < 0) {
          if (errors.length < 5) errors.push('第 ' + ln + ' 行：数值不能为负数（' + name + ' = ' + num + '）');
          return;
        }
        var cat = categoryIdx !== -1 ? String(cells[categoryIdx] || '').trim() : '';
        var ii = ensureItem(name, cat);
        if (known[ii][year] !== undefined) {
          warnings.push('第 ' + ln + ' 行：重复的 ' + year + ' / ' + name + '，已采用后出现的数值');
        }
        known[ii][year] = num;
        if (eventIdx !== -1) {
          var ev = String(cells[eventIdx] || '').trim();
          if (ev) events[year] = ev;
        }
        valueLine.push(num);
      });
    } else {
      var itemCols = [];
      header.forEach(function (h, idx) {
        if (idx === yearIdx) return;
        var kind = headerKind(h);
        if (kind === 'event' || kind === 'category' || kind === 'item' || kind === 'value') return;
        if (String(h).trim() === '') return;
        if (itemCols.some(function (c) { return c.name === String(h).trim(); })) {
          errors.push('表头存在重复列名：' + String(h).trim());
          return;
        }
        itemCols.push({ idx: idx, name: String(h).trim() });
      });
      if (itemCols.length < 2) errors.push('宽表格式至少需要 2 个数据列（除年份列外）');
      if (itemCols.length > 30) errors.push('最多支持 30 个条目');
      if (!errors.length) {
        itemCols.forEach(function (c) { ensureItem(c.name, ''); });
        dataRows.forEach(function (row) {
          var cells = row.cells;
          var ln = row.line;
          if (cells.length <= yearIdx || cells[yearIdx] === undefined) {
            if (errors.length < 5) errors.push('第 ' + ln + ' 行：缺少年份');
            return;
          }
          var year = parseYearCell(cells[yearIdx]);
          if (year === null) {
            if (errors.length < 5) errors.push('第 ' + ln + ' 行：年份 “' + String(cells[yearIdx] || '').trim() + '” 无效（需为四位年份，如 2024）');
            return;
          }
          itemCols.forEach(function (col, ii) {
            var raw = cells[col.idx];
            if (raw === undefined || String(raw).trim() === '') return; // missing → gap fill
            var num = parseNumberCell(raw);
            if (num === null) return;
            if (isNaN(num) || !isFinite(num)) {
              if (errors.length < 5) errors.push('第 ' + ln + ' 行：' + col.name + ' 的数值 “' + String(raw).trim() + '” 不是有效数字');
              return;
            }
            if (num < 0) {
              if (errors.length < 5) errors.push('第 ' + ln + ' 行：数值不能为负数（' + col.name + ' = ' + num + '）');
              return;
            }
            known[ii][year] = num;
            valueLine.push(num);
          });
        });
      }
    }

    if (errors.length) return { ok: false, errors: errors.slice(0, 6), warnings: warnings.slice(0, 6) };
    if (items.length < 2) return { ok: false, errors: ['至少需要 2 个条目（项目/公司/语言）才能进行排名赛跑'] };
    if (items.length > 30) return { ok: false, errors: ['条目数量过多（最多支持 30 个）'] };

    var yearSet = {};
    known.forEach(function (map) { Object.keys(map).forEach(function (y) { yearSet[y] = true; }); });
    var years = Object.keys(yearSet).map(Number).sort(function (a, b) { return a - b; });
    if (!validateYearRange(years, errors)) return { ok: false, errors: errors };

    // Build dense matrix with sensible gap filling.
    var matrix = years.map(function () { return new Array(items.length).fill(0); });
    items.forEach(function (item, ii) {
      var filled = fillSparse(known[ii], years);
      years.forEach(function (y, yi) { matrix[yi][ii] = roundTo(filled[y] || 0, 4); });
    });

    var anyPositive = false;
    matrix.forEach(function (row) { row.forEach(function (v) { if (v > 0) anyPositive = true; }); });
    if (!anyPositive) return { ok: false, errors: ['所有数值均为 0，无法生成有意义的动画'] };

    // Fractions decide default decimals when not set in metadata.
    var maxFrac = 0;
    var flat = matrix.reduce(function (a, b) { return a.concat(b); }, []);
    flat.forEach(function (v) {
      var frac = Math.abs(v - Math.round(v));
      if (frac > 1e-9) maxFrac = Math.max(maxFrac, 1);
    });
    var decimals = meta.decimals !== undefined ? meta.decimals : (maxFrac ? 1 : 0);

    var catLabels = [];
    var catIdByLabel = {};
    items.forEach(function (item, ii) {
      var label = categories[ii] || '数据系列';
      if (!catIdByLabel[label]) {
        var cid = slugify(label, 'cat-' + (catLabels.length + 1));
        if (catIdByLabel[cid]) cid = cid + '-' + (catLabels.length + 1);
        catIdByLabel[label] = cid;
        catLabels.push({ id: cid, label: label });
      }
      item.categoryId = catIdByLabel[label];
    });

    var title = meta.title || '自定义数据集';
    var unit = meta.unit || '';
    var subtitle = years[0] + '–' + years[years.length - 1] + ' · ' + items.length + ' 个条目 · 自定义 CSV';
    if (unit) subtitle += ' · ' + unit;

    var dataset = {
      id: 'custom',
      title: title,
      subtitle: subtitle,
      metricLabel: unit || '数值',
      unit: unit,
      decimals: decimals,
      format: {
        kind: 'number',
        prefix: meta.prefix || '',
        suffix: meta.suffix || '',
        decimals: decimals
      },
      startYear: years[0],
      endYear: years[years.length - 1],
      years: years,
      items: items,
      categories: catLabels,
      values: matrix,
      events: events,
      isCustom: true
    };

    return { ok: true, dataset: dataset, warnings: warnings.slice(0, 6) };
  }

  /* ============================================================
   * Export
   * ============================================================ */

  var api = {
    clamp: clamp,
    lerp: lerp,
    easeInOutCubic: easeInOutCubic,
    easeOutCubic: easeOutCubic,
    smoothstep: smoothstep,
    niceStep: niceStep,
    niceCeil: niceCeil,
    roundTo: roundTo,
    pchipCurve: pchipCurve,
    materializeDataset: materializeDataset,
    locateSegment: locateSegment,
    sampleValues: sampleValues,
    rankValues: rankValues,
    buildHistory: buildHistory,
    getLeader: getLeader,
    addThousands: addThousands,
    formatValue: formatValue,
    formatAxisTick: formatAxisTick,
    formatPercent: formatPercent,
    parseCSV: parseCSV,
    parseDelimited: parseDelimited,
    parseNumberCell: parseNumberCell,
    parseYearCell: parseYearCell,
    autoBadge: autoBadge,
    slugify: slugify,
    SAMPLE_CSV: SAMPLE_CSV
  };

  root.BCRCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);