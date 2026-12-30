/* ============================================================
   03 · Render core: rich text, syntax highlighting, chart & shape
        geometry (primitives), SVG string builder, element DOM
   ============================================================ */
'use strict';

const R = function (v) { return U.round(v, 2); };

/* ---------------- Rich text markup: **bold** and ==accent== ---------------- */
function parseInline(text) {
  const segs = [];
  const str = String(text === undefined || text === null ? '' : text);
  const re = /(\*\*[^*]+\*\*|==[^=]+==)/g;
  let last = 0, m;
  while ((m = re.exec(str))) {
    if (m.index > last) segs.push({ t: str.slice(last, m.index) });
    const tok = m[0];
    if (tok.slice(0, 2) === '**') segs.push({ t: tok.slice(2, -2), b: true });
    else segs.push({ t: tok.slice(2, -2), a: true });
    last = m.index + tok.length;
  }
  if (last < str.length) segs.push({ t: str.slice(last) });
  return segs;
}
function parseRichLines(text) {
  return String(text === undefined || text === null ? '' : text).split('\n').map(function (line) {
    let bullet = false;
    if (/^\s*[-•]\s+/.test(line)) { bullet = true; line = line.replace(/^\s*[-•]\s+/, ''); }
    return { bullet: bullet, segs: parseInline(line) };
  });
}
function inlineSegsHTML(segs) {
  return segs.map(function (s) {
    const t = U.esc(s.t);
    if (s.a) return '<span class="rt-accent">' + t + '</span>';
    if (s.b) return '<span class="rt-strong">' + t + '</span>';
    return t;
  }).join('');
}
function inlineHTML(text) {
  return inlineSegsHTML(parseInline(text));
}
function richHTML(text) {
  return parseRichLines(text).map(function (l) {
    if (l.bullet) return '<div class="rt-line bullet"><span class="rt-bullet">•</span><span class="rt-bullet-text">' + inlineSegsHTML(l.segs) + '</span></div>';
    const html = inlineSegsHTML(l.segs);
    return '<div class="rt-line">' + (html || '<br>') + '</div>';
  }).join('');
}

/* ---------------- Lightweight syntax highlighter ---------------- */
const LANG_META = {
  javascript: {
    label: 'JS', line: '//', block: ['/*', '*/'], quotes: '"\'`',
    keywords: ['const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'of', 'in', 'new', 'class', 'extends', 'import', 'export', 'from', 'default', 'async', 'await', 'try', 'catch', 'finally', 'throw', 'typeof', 'instanceof', 'switch', 'case', 'break', 'continue', 'this', 'delete', 'void', 'yield', 'static', 'get', 'set'],
    lits: ['true', 'false', 'null', 'undefined', 'NaN']
  },
  python: {
    label: 'PY', line: '#', block: null, quotes: '"\'', triple: true,
    keywords: ['def', 'class', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not', 'and', 'or', 'is', 'import', 'from', 'as', 'with', 'try', 'except', 'finally', 'raise', 'yield', 'lambda', 'pass', 'break', 'continue', 'global', 'nonlocal', 'assert', 'async', 'await', 'del'],
    lits: ['True', 'False', 'None']
  },
  sql: {
    label: 'SQL', line: '--', block: ['/*', '*/'], quotes: '"\'', caseInsensitive: true,
    keywords: ['SELECT', 'FROM', 'WHERE', 'GROUP', 'BY', 'ORDER', 'LIMIT', 'OFFSET', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'FULL', 'ON', 'AS', 'AND', 'OR', 'NOT', 'IN', 'IS', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE', 'TABLE', 'ALTER', 'DROP', 'INDEX', 'VIEW', 'HAVING', 'UNION', 'ALL', 'DISTINCT', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'DESC', 'ASC', 'WITH', 'OVER', 'PARTITION', 'EXPLAIN', 'ANALYZE'],
    lits: ['NULL', 'TRUE', 'FALSE']
  },
  json: {
    label: 'JSON', line: null, block: null, quotes: '"',
    keywords: [], lits: ['true', 'false', 'null']
  },
  go: {
    label: 'GO', line: '//', block: ['/*', '*/'], quotes: '"\'`',
    keywords: ['package', 'import', 'func', 'return', 'if', 'else', 'for', 'range', 'var', 'const', 'type', 'struct', 'interface', 'map', 'chan', 'go', 'defer', 'select', 'case', 'switch', 'default', 'break', 'continue', 'fallthrough'],
    lits: ['true', 'false', 'nil']
  }
};

function tokenizeCode(code, lang) {
  const def = LANG_META[lang] || LANG_META.javascript;
  const kw = new Set(def.keywords.map(function (k) { return def.caseInsensitive ? k.toUpperCase() : k; }));
  const lits = new Set(def.lits.map(function (k) { return def.caseInsensitive ? k.toUpperCase() : k; }));
  const lines = String(code === undefined || code === null ? '' : code).split('\n');
  const out = [];
  let inBlock = false;
  for (const line of lines) {
    const toks = [];
    let i = 0;
    const n = line.length;
    let buf = '';
    const flush = function () { if (buf) { toks.push({ t: buf, c: 'txt' }); buf = ''; } };
    const push = function (t, c) { flush(); if (t) toks.push({ t: t, c: c }); };
    while (i < n) {
      if (inBlock) {
        const end = line.indexOf('*/', i);
        if (end === -1) { push(line.slice(i), 'com'); i = n; }
        else { push(line.slice(i, end + 2), 'com'); i = end + 2; inBlock = false; }
        continue;
      }
      const ch = line.charAt(i);
      if (def.block && line.startsWith(def.block[0], i)) {
        const end = line.indexOf(def.block[1], i + 2);
        if (end === -1) { push(line.slice(i), 'com'); i = n; inBlock = true; }
        else { push(line.slice(i, end + 2), 'com'); i = end + 2; }
        continue;
      }
      if (def.line && line.startsWith(def.line, i)) { push(line.slice(i), 'com'); i = n; continue; }
      if (def.triple && (line.startsWith('"""', i) || line.startsWith("'''", i))) {
        const q = line.slice(i, i + 3);
        const end = line.indexOf(q, i + 3);
        if (end === -1) { push(line.slice(i), 'str'); i = n; }
        else { push(line.slice(i, end + 3), 'str'); i = end + 3; }
        continue;
      }
      if (def.quotes.indexOf(ch) !== -1) {
        const quote = ch;
        let j = i + 1, closed = false;
        while (j < n) {
          if (line.charAt(j) === '\\') { j += 2; continue; }
          if (line.charAt(j) === quote) { j++; closed = true; break; }
          j++;
        }
        if (!closed) j = n;
        let cls = 'str';
        if (lang === 'json') {
          let k = j; while (k < n && line.charAt(k) === ' ') k++;
          if (line.charAt(k) === ':') cls = 'fn';
        }
        push(line.slice(i, j), cls);
        i = j;
        continue;
      }
      if (/[0-9]/.test(ch) && !/[A-Za-z_$]/.test(line.charAt(i - 1) || '')) {
        let j = i;
        while (j < n && /[0-9._]/.test(line.charAt(j))) j++;
        if (line.charAt(j) === 'e' || line.charAt(j) === 'E') {
          let k = j + 1;
          if (line.charAt(k) === '+' || line.charAt(k) === '-') k++;
          if (/[0-9]/.test(line.charAt(k) || '')) { while (k < n && /[0-9]/.test(line.charAt(k))) k++; j = k; }
        }
        push(line.slice(i, j), 'num'); i = j; continue;
      }
      if (/[A-Za-z_$]/.test(ch)) {
        let j = i + 1;
        while (j < n && /[A-Za-z0-9_$]/.test(line.charAt(j))) j++;
        const word = line.slice(i, j);
        const check = def.caseInsensitive ? word.toUpperCase() : word;
        let k = j; while (k < n && line.charAt(k) === ' ') k++;
        if (kw.has(check)) push(word, 'kw');
        else if (lits.has(check)) push(word, 'num');
        else if (line.charAt(k) === '(') push(word, 'fn');
        else push(word, 'txt');
        i = j; continue;
      }
      if (/[{}()\[\];,.:]/.test(ch)) { push(ch, 'op'); i++; continue; }
      if (/[+\-*/%=<>!&|^~?@#]/.test(ch)) {
        let j = i + 1;
        while (j < n && /[+\-*/%=<>!&|^~?@]/.test(line.charAt(j))) j++;
        push(line.slice(i, j), 'op'); i = j; continue;
      }
      buf += ch; i++;
    }
    flush();
    if (!toks.length) toks.push({ t: '', c: 'txt' });
    out.push(toks);
  }
  return out;
}
function codeLineHTML(toks) {
  return toks.map(function (t) {
    if (t.c === 'txt') return U.esc(t.t);
    return '<span class="tk-' + t.c + '">' + U.esc(t.t) + '</span>';
  }).join('');
}

/* ---------------- Geometry primitives ---------------- */
function niceCeil(v) {
  if (!(v > 0)) return 1;
  const exp = Math.floor(Math.log10(v));
  const base = Math.pow(10, exp);
  const f = v / base;
  let nice;
  if (f <= 1) nice = 1; else if (f <= 2) nice = 2; else if (f <= 2.5) nice = 2.5; else if (f <= 5) nice = 5; else nice = 10;
  return nice * base;
}
function smoothPath(pts) {
  if (!pts.length) return '';
  if (pts.length === 1) return 'M ' + R(pts[0].x) + ' ' + R(pts[0].y);
  let d = 'M ' + R(pts[0].x) + ' ' + R(pts[0].y);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
    d += ' C ' + R(c1x) + ' ' + R(c1y) + ', ' + R(c2x) + ' ' + R(c2y) + ', ' + R(p2.x) + ' ' + R(p2.y);
  }
  return d;
}
function barPath(x, y, w, h, rad) {
  if (h <= 0) return '';
  const rr = Math.min(rad, w / 2, h);
  if (rr <= 0.5) return 'M ' + R(x) + ' ' + R(y) + ' H ' + R(x + w) + ' V ' + R(y + h) + ' H ' + R(x) + ' Z';
  return 'M ' + R(x) + ' ' + R(y + h) + ' V ' + R(y + rr) +
    ' Q ' + R(x) + ' ' + R(y) + ' ' + R(x + rr) + ' ' + R(y) +
    ' H ' + R(x + w - rr) + ' Q ' + R(x + w) + ' ' + R(y) + ' ' + R(x + w) + ' ' + R(y + rr) +
    ' V ' + R(y + h) + ' Z';
}
function arcPoint(cx, cy, r, angle) { return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) }; }

/* ---------------- Sparkline geometry ---------------- */
function sparkGeometry(values, w, h, color) {
  const arr = (values || []).map(Number).filter(function (v) { return isFinite(v); });
  if (arr.length < 2) return [];
  let min = Math.min.apply(null, arr), max = Math.max.apply(null, arr);
  const span = (max - min) || 1;
  const pad = Math.max(2, h * 0.1);
  const pts = arr.map(function (v, i) {
    return {
      x: 3 + (w - 8) * i / (arr.length - 1),
      y: h - pad - (h - pad * 2) * ((v - min) / span)
    };
  });
  const line = smoothPath(pts);
  const area = line + ' L ' + R(pts[pts.length - 1].x) + ' ' + R(h) + ' L ' + R(pts[0].x) + ' ' + R(h) + ' Z';
  return [
    { kind: 'path', d: area, fill: color || 'accent', stroke: 'none', strokeWidth: 0, opacity: 0.14 },
    { kind: 'path', d: line, fill: 'none', stroke: color || 'accent', strokeWidth: Math.max(1.8, w * 0.028) },
    { kind: 'circle', cx: pts[pts.length - 1].x, cy: pts[pts.length - 1].y, r: Math.max(2.4, w * 0.032), fill: color || 'accent' }
  ];
}

/* ---------------- Chart geometry (bar / line / donut) ---------------- */
function chartDataValues(el) {
  return (el.series || []).map(function (s) { return (s.values || []).map(Number); });
}
function chartGeometry(el, values, opts) {
  opts = opts || {};
  const w = el.w, h = el.h;
  const vals = values || chartDataValues(el);
  const prims = [];
  const pad = 20;
  const fs = U.clamp(Math.round(h * 0.052), 11, 17);
  const titleFs = Math.round(fs * 1.24);
  const titleBase = 18 + titleFs * 0.86;
  const labels = el.labels || [];
  const series = el.series || [];
  const type = el.chartType || 'bar';

  if (el.title) {
    prims.push({ kind: 'text', x: pad + 2, y: titleBase, text: el.title, size: titleFs, fill: 'ink', weight: 700, anchor: 'start' });
  }
  let top = el.title ? titleBase + 14 : pad;

  /* legend (top-right) */
  if (el.showLegend && series.length && type !== 'donut') {
    let lx = w - pad - 2;
    const ly = el.title ? titleBase : pad + fs * 0.6;
    for (let j = series.length - 1; j >= 0; j--) {
      const name = String(series[j].name || '');
      const tw = name.length * fs * 0.96 + 2;
      lx -= tw + 2;
      prims.push({ kind: 'text', x: lx, y: ly, text: name, size: R(fs * 0.88), fill: 'muted', weight: 500, anchor: 'start' });
      lx -= 15;
      prims.push({ kind: 'circle', cx: lx + 4.5, cy: ly - fs * 0.31, r: 4.2, fill: series[j].color || 'accent' });
      lx -= 16;
    }
    if (!el.title) top = pad + fs + 10;
  }

  if (type === 'donut') return donutGeometry(el, w, h, vals, fs, titleFs, top, prims, opts);

  /* ---- cartesian (bar / line) ---- */
  const n = Math.max(1, labels.length);
  const m = Math.max(1, series.length);
  const x0 = pad + Math.round(fs * 2.3);
  const x1 = w - pad;
  const y0 = top + 10;
  const y1 = h - pad - Math.round(fs * 1.85);
  let maxVal = 0;
  vals.forEach(function (arr) { (arr || []).forEach(function (v) { if (v > maxVal) maxVal = v; }); });
  if (!(maxVal > 0)) maxVal = 1;
  const nice = niceCeil(maxVal * 1.07);
  const ticks = 4;
  for (let i = 0; i <= ticks; i++) {
    const val = nice * i / ticks;
    const y = y1 - (y1 - y0) * i / ticks;
    if (el.showGrid !== false) {
      prims.push({ kind: 'line', x1: x0, y1: y, x2: x1, y2: y, stroke: 'line', strokeWidth: 1, opacity: i === 0 ? 0.85 : 0.5, dash: i === 0 ? '' : '2 5' });
    }
    prims.push({ kind: 'text', x: x0 - 9, y: y + fs * 0.31, text: U.compactNumber(val), size: R(fs * 0.8), fill: 'muted', weight: 500, anchor: 'end' });
  }
  const slot = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    prims.push({ kind: 'text', x: x0 + slot * (i + 0.5), y: y1 + fs * 1.42, text: labels[i], size: R(fs * 0.84), fill: 'muted', weight: 500, anchor: 'middle' });
  }

  if (type === 'bar') {
    const groupW = slot * U.clamp(0.72 - (m - 1) * 0.1, 0.34, 0.62);
    const gap = Math.max(3, Math.round(fs * 0.26));
    const barW = Math.max(4, (groupW - gap * (m - 1)) / m);
    for (let j = 0; j < series.length; j++) {
      const arr = vals[j] || [];
      const color = series[j].color || 'accent';
      for (let i = 0; i < n; i++) {
        const v = Number(arr[i]) || 0;
        const bh = U.clamp(v / nice, 0, 1.08) * (y1 - y0);
        const x = x0 + slot * i + (slot - groupW) / 2 + j * (barW + gap);
        const y = y1 - bh;
        const d = barPath(x, y, barW, bh, Math.min(6, barW / 2));
        if (d) prims.push({ kind: 'path', d: d, fill: color, stroke: 'none', strokeWidth: 0 });
        if (el.showValues && v >= 0) {
          prims.push({ kind: 'text', x: x + barW / 2, y: y - fs * 0.42, text: U.compactNumber(v), size: R(fs * 0.76), fill: 'ink', weight: 700, anchor: 'middle' });
        }
      }
    }
  } else {
    /* line */
    for (let j = 0; j < series.length; j++) {
      const arr = vals[j] || [];
      const color = series[j].color || 'accent';
      const pts = [];
      for (let i = 0; i < n; i++) {
        const v = Number(arr[i]) || 0;
        pts.push({ x: x0 + slot * (i + 0.5), y: y1 - U.clamp(v / nice, 0, 1.08) * (y1 - y0) });
      }
      const path = smoothPath(pts);
      const area = path + ' L ' + R(pts[pts.length - 1].x) + ' ' + R(y1) + ' L ' + R(pts[0].x) + ' ' + R(y1) + ' Z';
      prims.push({ kind: 'path', d: area, fill: color, stroke: 'none', strokeWidth: 0, opacity: 0.09 });
      prims.push({ kind: 'path', d: path, fill: 'none', stroke: color, strokeWidth: Math.max(2.4, fs * 0.19) });
      for (let i = 0; i < pts.length; i++) {
        prims.push({ kind: 'circle', cx: pts[i].x, cy: pts[i].y, r: Math.max(3.4, fs * 0.28), fill: 'surface', stroke: color, strokeWidth: Math.max(2.2, fs * 0.16) });
        if (el.showValues) {
          const v = Number(arr[i]) || 0;
          prims.push({ kind: 'text', x: pts[i].x, y: pts[i].y - fs * 0.68, text: U.compactNumber(v), size: R(fs * 0.76), fill: 'ink', weight: 700, anchor: 'middle' });
        }
      }
    }
  }
  return prims;
}

function donutGeometry(el, w, h, vals, fs, titleFs, top, prims, opts) {
  const pad = 20;
  const labels = el.labels || [];
  const series = el.series || [];
  const arr = (vals[0] || []).map(Number);
  const n = Math.min(labels.length, arr.length);
  const palette = ['accent', 'accent2', 'accent3', 'ink'];
  const firstColor = (series[0] && series[0].color) || 'accent';
  const colors = n ? [firstColor].concat(palette.filter(function (c) { return c !== firstColor; })) : palette;
  const total = arr.slice(0, n).reduce(function (s, v) { return s + Math.max(0, v); }, 0);
  const sweep = opts.sweep === undefined ? 1 : U.clamp(opts.sweep, 0, 1);

  const availTop = Math.max(top, pad + 4);
  const availH = h - availTop - 14;
  const areaW = w * 0.42;
  const cx = 16 + areaW / 2;
  const cy = availTop + availH / 2;
  const Rr = Math.max(18, Math.min(areaW * 0.43, availH * 0.47));
  const rInner = Rr * 0.64;
  const sw = Rr - rInner;
  const rMid = Rr - sw / 2;

  prims.push({ kind: 'circle', cx: cx, cy: cy, r: rMid, fill: 'none', stroke: 'line', strokeWidth: sw, opacity: 0.42 });
  if (total > 0 && sweep > 0) {
    const gapAngle = 0.035;
    let a = -Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const portion = Math.max(0, arr[i]) / total;
      const full = portion * Math.PI * 2 * sweep;
      const color = colors[i % colors.length];
      if (full - gapAngle >= 0.03) {
        if (full >= Math.PI * 2 - 0.0005) {
          prims.push({ kind: 'circle', cx: cx, cy: cy, r: rMid, fill: 'none', stroke: color, strokeWidth: sw });
        } else {
          prims.push({ kind: 'arc', cx: cx, cy: cy, r: rMid, start: a + gapAngle / 2, end: a + full - gapAngle / 2, stroke: color, strokeWidth: sw });
        }
      }
      a += full;
    }
  }
  /* center text */
  const centerText = el.centerText ? String(el.centerText) : U.formatNumber(total);
  const centerMain = Math.round(fs * 2.1);
  prims.push({ kind: 'text', x: cx, y: cy + centerMain * 0.16, text: centerText, size: centerMain, fill: 'ink', weight: 800, anchor: 'middle', font: 'display' });
  const subFs = Math.max(10.5, Math.round(fs * 0.86));
  prims.push({ kind: 'text', x: cx, y: cy + centerMain * 0.36 + subFs * 1.1, text: el.centerSub || '合计', size: subFs, fill: 'muted', weight: 600, anchor: 'middle' });

  /* right legend */
  if (el.showLegend !== false && n > 0) {
    const xL = areaW + 34;
    const rowH = Math.min(36, Math.floor(availH / Math.max(n, 1)));
    const startY = cy - rowH * n / 2;
    for (let i = 0; i < n; i++) {
      const midY = startY + rowH * (i + 0.5);
      const color = colors[i % colors.length];
      prims.push({ kind: 'circle', cx: xL + 6, cy: midY, r: 5, fill: color });
      prims.push({ kind: 'text', x: xL + 19, y: midY + fs * 0.34, text: String(labels[i]), size: fs, fill: 'ink', weight: 600, anchor: 'start' });
      const pct = total > 0 ? Math.round((Math.max(0, arr[i]) / total) * 100) : 0;
      prims.push({ kind: 'text', x: w - pad - 2, y: midY + fs * 0.34, text: pct + '%', size: fs, fill: 'ink', weight: 800, anchor: 'end' });
    }
  }
  return prims;
}

/* ---------------- Ring & line & poly shape geometry ---------------- */
function ringGeometry(el) {
  const w = el.w, h = el.h;
  const sw = Math.max(2, Math.min(Number(el.ringWidth) || 16, Math.min(w, h) / 2 - 2));
  const cx = w / 2, cy = h / 2;
  const radius = Math.min(w, h) / 2 - 3;
  const rMid = Math.max(1, radius - sw / 2);
  const prims = [];
  prims.push({ kind: 'circle', cx: cx, cy: cy, r: rMid, fill: 'none', stroke: el.track || 'line', strokeWidth: sw, opacity: 0.42 });
  const prog = U.clamp(Number(el.progress) || 0, 0, 100) / 100;
  if (prog > 0.0005) {
    const color = el.fill || 'accent';
    if (prog >= 0.9995) prims.push({ kind: 'circle', cx: cx, cy: cy, r: rMid, fill: 'none', stroke: color, strokeWidth: sw });
    else prims.push({ kind: 'arc', cx: cx, cy: cy, r: rMid, start: -Math.PI / 2, end: -Math.PI / 2 + Math.PI * 2 * prog, stroke: color, strokeWidth: sw });
  }
  if (el.label) {
    const fs = Number(el.labelSize) || Math.round(Math.min(w, h) * 0.2);
    const font = 'display';
    if (el.sublabel) {
      const subFs = Math.max(10, Math.round(fs * 0.28));
      const gap = Math.max(4, Math.round(fs * 0.08));
      const totalH = fs + gap + subFs;
      const top = cy - totalH / 2 + fs * 0.09;
      prims.push({ kind: 'text', x: cx, y: top + fs * 0.8, text: el.label, size: fs, weight: 800, fill: el.labelColor || 'ink', anchor: 'middle', font: font });
      prims.push({ kind: 'text', x: cx, y: top + fs + gap + subFs * 0.78, text: el.sublabel, size: subFs, weight: 600, fill: 'muted', anchor: 'middle', font: 'body' });
    } else {
      prims.push({ kind: 'text', x: cx, y: cy + fs * 0.34, text: el.label, size: fs, weight: 800, fill: el.labelColor || 'ink', anchor: 'middle', font: font });
    }
  }
  return prims;
}

function polyShapeGeometry(el) {
  const w = el.w, h = el.h;
  const fill = el.fill || 'none';
  const sw = Number(el.strokeWidth) || 0;
  const stroke = el.stroke && el.stroke !== 'none' && sw > 0 ? el.stroke : 'none';
  const base = { fill: fill, stroke: stroke, strokeWidth: sw };
  switch (el.shapeType) {
    case 'rect':
      return [{ kind: 'rect', x: sw / 2, y: sw / 2, w: Math.max(0, w - sw), h: Math.max(0, h - sw), rx: 0, fill: fill, stroke: stroke, strokeWidth: sw }];
    case 'pill':
      return [{ kind: 'rect', x: sw / 2, y: sw / 2, w: Math.max(0, w - sw), h: Math.max(0, h - sw), rx: Math.max(0, Math.min(w, h) / 2 - sw / 2), fill: fill, stroke: stroke, strokeWidth: sw }];
    case 'ellipse':
      return [{ kind: 'ellipse', cx: w / 2, cy: h / 2, rx: Math.max(0, w / 2 - sw / 2), ry: Math.max(0, h / 2 - sw / 2), fill: fill, stroke: stroke, strokeWidth: sw }];
    case 'diamond': {
      const i = sw / 2 + 0.5;
      return [{ kind: 'poly', points: [w / 2, i, w - i, h / 2, w / 2, h - i, i, h / 2].map(R).join(' '), fill: fill, stroke: stroke, strokeWidth: sw }];
    }
    case 'triangle': {
      const i = sw / 2 + 0.5;
      return [{ kind: 'poly', points: [w / 2, i, w - i, h - i, i, h - i].map(R).join(' '), fill: fill, stroke: stroke, strokeWidth: sw }];
    }
    case 'arrow': {
      const i = sw / 2 + 0.5;
      return [{ kind: 'poly', points: [i, i, w * 0.72, i, w - i, h / 2, w * 0.72, h - i, i, h - i].map(R).join(' '), fill: fill, stroke: stroke, strokeWidth: sw }];
    }
    case 'roundRect':
    default: {
      const rx = Math.min(Number(el.radius) || 0, Math.min(w, h) / 2 - sw / 2);
      return [{ kind: 'rect', x: sw / 2, y: sw / 2, w: Math.max(0, w - sw), h: Math.max(0, h - sw), rx: Math.max(0, rx), fill: fill, stroke: stroke, strokeWidth: sw }];
    }
  }
}

function lineGeometry(el) {
  const w = el.w, h = el.h;
  const sw = Math.max(1, Number(el.strokeWidth) || 2);
  const color = el.stroke && el.stroke !== 'none' ? el.stroke : 'accent';
  const dash = el.dash ? R(sw * 2.4) + ' ' + R(sw * 2.4) : '';
  const head = Math.max(8, sw * 3.4);
  const padX = sw + 1;
  const prims = [];
  if (el.shapeType === 'line') {
    const cy = h / 2;
    const x1 = padX;
    const x2 = w - (el.arrowHead ? head : padX);
    prims.push({ kind: 'line', x1: x1, y1: cy, x2: x2, y2: cy, stroke: color, strokeWidth: sw, dash: dash });
    if (el.arrowHead) prims.push({ kind: 'poly', points: [w - 0.5, cy, x2 - 0.5, cy - head * 0.52, x2 - 0.5, cy + head * 0.52].map(R).join(' '), fill: color, stroke: 'none', strokeWidth: 0 });
    return prims;
  }
  /* elbow connector */
  const yA = h * 0.78, yB = h * 0.22, midX = w * 0.36;
  const x1 = padX;
  const x2 = w - (el.arrowHead ? head : padX);
  let d;
  if (h < 44) {
    d = 'M ' + R(x1) + ' ' + R(yA) + ' L ' + R(midX) + ' ' + R(yA) + ' L ' + R(midX) + ' ' + R(yB) + ' L ' + R(x2) + ' ' + R(yB);
  } else {
    const c = 10;
    d = 'M ' + R(x1) + ' ' + R(yA) +
      ' L ' + R(midX - c) + ' ' + R(yA) + ' Q ' + R(midX) + ' ' + R(yA) + ' ' + R(midX) + ' ' + R(yA - c) +
      ' L ' + R(midX) + ' ' + R(yB + c) + ' Q ' + R(midX) + ' ' + R(yB) + ' ' + R(midX + c) + ' ' + R(yB) +
      ' L ' + R(x2) + ' ' + R(yB);
  }
  prims.push({ kind: 'path', d: d, fill: 'none', stroke: color, strokeWidth: sw, dash: dash, linecap: 'round' });
  if (el.arrowHead) prims.push({ kind: 'poly', points: [w - 0.5, yB, x2 - 0.5, yB - head * 0.52, x2 - 0.5, yB + head * 0.52].map(R).join(' '), fill: color, stroke: 'none', strokeWidth: 0 });
  return prims;
}

/* ---------------- Primitives → SVG string ---------------- */
function primitivesToSVGString(prims, w, h) {
  const parts = [];
  for (const p of prims) {
    const op = p.opacity !== undefined && p.opacity !== 1 ? ' opacity="' + U.round(p.opacity, 3) + '"' : '';
    const fill = p.fill !== undefined && p.fill !== 'none' && p.fill !== 'transparent' ? ' fill="' + U.colorCss(p.fill) + '"' : ' fill="none"';
    const hasStroke = p.stroke && p.stroke !== 'none';
    const stroke = hasStroke ? ' stroke="' + U.colorCss(p.stroke) + '" stroke-width="' + R(p.strokeWidth === undefined ? 1 : p.strokeWidth) + '"' : '';
    const dash = p.dash ? ' stroke-dasharray="' + p.dash + '"' : '';
    switch (p.kind) {
      case 'rect':
        parts.push('<rect x="' + R(p.x) + '" y="' + R(p.y) + '" width="' + R(Math.max(0, p.w)) + '" height="' + R(Math.max(0, p.h)) + '" rx="' + R(p.rx || 0) + '"' + fill + stroke + dash + op + '/>');
        break;
      case 'circle':
        parts.push('<circle cx="' + R(p.cx) + '" cy="' + R(p.cy) + '" r="' + R(Math.max(0, p.r)) + '"' + fill + stroke + dash + op + '/>');
        break;
      case 'ellipse':
        parts.push('<ellipse cx="' + R(p.cx) + '" cy="' + R(p.cy) + '" rx="' + R(Math.max(0, p.rx)) + '" ry="' + R(Math.max(0, p.ry)) + '"' + fill + stroke + dash + op + '/>');
        break;
      case 'arc': {
        const start = p.start, end = p.end;
        const s = arcPoint(p.cx, p.cy, p.r, start);
        const e = arcPoint(p.cx, p.cy, p.r, end);
        const large = (end - start) > Math.PI ? 1 : 0;
        const d = 'M ' + R(s.x) + ' ' + R(s.y) + ' A ' + R(p.r) + ' ' + R(p.r) + ' 0 ' + large + ' 1 ' + R(e.x) + ' ' + R(e.y);
        parts.push('<path d="' + d + '" fill="none" stroke="' + U.colorCss(p.stroke || 'accent') + '" stroke-width="' + R(p.strokeWidth || 1) + '" stroke-linecap="butt"' + op + '/>');
        break;
      }
      case 'line':
        parts.push('<line x1="' + R(p.x1) + '" y1="' + R(p.y1) + '" x2="' + R(p.x2) + '" y2="' + R(p.y2) + '" stroke="' + U.colorCss(p.stroke || 'ink') + '" stroke-width="' + R(p.strokeWidth || 1) + '" stroke-linecap="round"' + dash + op + '/>');
        break;
      case 'path':
        parts.push('<path d="' + p.d + '"' + fill + stroke + dash + op + ' stroke-linecap="' + (p.linecap || 'round') + '" stroke-linejoin="round"/>');
        break;
      case 'poly':
        parts.push('<polygon points="' + p.points + '"' + fill + stroke + op + ' stroke-linejoin="round"/>');
        break;
      case 'text':
        parts.push('<text x="' + R(p.x) + '" y="' + R(p.y) + '" font-size="' + R(p.size) + '" font-weight="' + (p.weight || 400) + '" fill="' + U.colorCss(p.fill || 'ink') + '" text-anchor="' + (p.anchor || 'start') + '" font-family="' + U.fontCss(p.font || 'body') + '"' + op + '>' + U.esc(p.text) + '</text>');
        break;
    }
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" style="width:100%;height:100%;display:block;overflow:visible">' + parts.join('') + '</svg>';
}

/* ---------------- Element HTML builders ---------------- */
function kpiSizes(el) {
  const w = el.w, h = el.h;
  return {
    padX: Math.round(U.clamp(w * 0.07, 16, 34)),
    padY: Math.round(U.clamp(h * 0.085, 13, 30)),
    titleSize: Math.round(U.clamp(h * 0.072, 11.5, 20) * 10) / 10,
    valueSize: Number(el.valueSize) || Math.round(U.clamp(h * 0.27, 40, 92)),
    descSize: Math.round(U.clamp(h * 0.058, 11, 16) * 10) / 10,
    deltaSize: Math.round(U.clamp(h * 0.054, 10, 13) * 10) / 10
  };
}
function renderKpiHTML(el) {
  const sz = kpiSizes(el);
  const accent = U.colorCss(el.color || 'accent');
  const bg = U.colorCss(el.bg || 'surface');
  const radius = Number(el.radius) || 0;
  const shadow = el.shadow ? 'box-shadow:var(--shadow-card);' : 'box-shadow:none;';
  const trend = el.trend || 'up';
  const sym = trend === 'up' ? '▲ ' : trend === 'down' ? '▼ ' : '';
  const hasSpark = el.spark && el.spark.length >= 2;
  const spark = hasSpark ? '<div class="kpi-spark">' + primitivesToSVGString(sparkGeometry(el.spark, 100, 50, el.color || 'accent'), 100, 50) + '</div>' : '';
  const prefix = el.prefix ? '<span class="kpi-affix kpi-prefix">' + U.esc(el.prefix) + '</span>' : '';
  const suffix = el.suffix ? '<span class="kpi-affix kpi-suffix">' + U.esc(el.suffix) + '</span>' : '';
  const delta = el.delta ? '<span class="kpi-delta ' + (trend === 'down' ? 'down' : trend === 'flat' ? 'flat' : 'up') + '" style="font-size:' + sz.deltaSize + 'px">' + sym + U.esc(el.delta) + '</span>' : '';
  const desc = el.desc ? '<div class="kpi-desc" style="font-size:' + sz.descSize + 'px">' + inlineHTML(el.desc) + '</div>' : '';
  return '<div class="kpi-card' + (hasSpark ? ' has-spark' : '') + '" style="background:' + bg + ';border-radius:' + radius + 'px;padding:' + sz.padY + 'px ' + sz.padX + 'px;' + shadow + '">' +
    '<div class="kpi-glow" style="background:' + accent + '"></div>' +
    '<div class="kpi-head">' +
      '<span class="kpi-title" style="font-size:' + sz.titleSize + 'px"><i style="background:' + accent + '"></i><span>' + U.esc(el.title || '') + '</span></span>' +
      delta +
    '</div>' +
    '<div class="kpi-value" style="font-size:' + sz.valueSize + 'px;color:' + accent + '">' + prefix +
      '<span class="kpi-num" data-value="' + (Number(el.value) || 0) + '" data-decimals="' + (Number(el.decimals) || 0) + '">' + U.formatNumber(el.value, el.decimals) + '</span>' + suffix +
    '</div>' +
    desc + spark +
  '</div>';
}
function renderTextHTML(el) {
  const bg = el.bg && el.bg !== 'transparent' && el.bg !== 'none' ? 'background:' + U.colorCss(el.bg) + ';' : '';
  const pad = Number(el.padding) || 0;
  const style = 'font-family:' + U.fontCss(el.font || 'body') + ';font-size:' + (Number(el.size) || 16) + 'px;font-weight:' + (el.weight || 400) +
    ';color:' + U.colorCss(el.color || 'ink') + ';text-align:' + (el.align || 'left') + ';line-height:' + (el.lineHeight || 1.4) +
    ';letter-spacing:' + (Number(el.letterSpacing) || 0) + 'em;padding:' + pad + 'px;border-radius:' + (Number(el.radius) || 0) + 'px;' + bg;
  return '<div class="text-inner" style="' + style + '">' + richHTML(el.text) + '</div>';
}
function renderChartHTML(el) {
  const bg = U.colorCss(el.bg || 'surface');
  const bgStyle = 'background:' + bg + ';border-radius:' + (Number(el.radius) || 0) + 'px;' + (el.shadow ? 'box-shadow:var(--shadow-card);' : 'box-shadow:none;');
  return '<div class="chart-card" style="' + bgStyle + '"><div class="chart-svg-wrap">' + primitivesToSVGString(chartGeometry(el), el.w, el.h) + '</div></div>';
}
function renderCodeHTML(el) {
  const meta = LANG_META[el.language] || { label: 'CODE' };
  const lines = tokenizeCode(el.code, el.language);
  const body = lines.map(function (toks, i) {
    const code = codeLineHTML(toks) || ' ';
    const ln = el.showLineNumbers !== false ? '<span class="ln">' + (i + 1) + '</span>' : '';
    return '<div class="code-line">' + ln + '<span class="lc">' + code + '</span></div>';
  }).join('');
  const shadow = el.shadow ? 'var(--shadow-card)' : 'none';
  return '<div class="code-card" style="border-radius:' + (Number(el.radius) || 0) + 'px;box-shadow:' + shadow + '">' +
    '<div class="code-head"><span class="code-dots"><i></i><i></i><i></i></span><span class="code-title">' + U.esc(el.title || '') + '</span><span class="code-lang">' + U.esc(meta.label) + '</span></div>' +
    '<div class="code-body" style="font-size:' + (Number(el.fontSize) || 15) + 'px">' + body + '</div>' +
  '</div>';
}
function renderShapeHTML(el) {
  if (el.shapeType === 'ring') {
    return '<div class="shape-svg-wrap">' + primitivesToSVGString(ringGeometry(el), el.w, el.h) + '</div>';
  }
  if (el.shapeType === 'line' || el.shapeType === 'connector') {
    return '<div class="shape-svg-wrap">' + primitivesToSVGString(lineGeometry(el), el.w, el.h) + '</div>';
  }
  const svg = primitivesToSVGString(polyShapeGeometry(el), el.w, el.h);
  const label = el.label ? '<div class="shape-label" style="color:' + U.colorCss(el.labelColor || 'ink') + ';font-size:' + (Number(el.labelSize) || 20) + 'px;font-weight:' + (el.labelWeight || 600) + '">' + richHTML(el.label) + '</div>' : '';
  return '<div class="shape-svg-wrap">' + svg + '</div>' + label;
}

function renderElementDOM(el, slide, opts) {
  opts = opts || {};
  const node = document.createElement('div');
  let cls = 'el el-' + el.type;
  if (el.shadow && (el.type === 'text' || el.type === 'shape')) cls += ' has-shadow';
  node.className = cls;
  node.dataset.id = el.id;
  node.dataset.type = el.type;
  node.style.left = el.x + 'px';
  node.style.top = el.y + 'px';
  node.style.width = el.w + 'px';
  node.style.height = el.h + 'px';
  node.style.opacity = (el.opacity === undefined ? 1 : el.opacity);
  if (el.type === 'text') node.innerHTML = renderTextHTML(el);
  else if (el.type === 'kpi') node.innerHTML = renderKpiHTML(el);
  else if (el.type === 'chart') node.innerHTML = renderChartHTML(el);
  else if (el.type === 'code') node.innerHTML = renderCodeHTML(el);
  else if (el.type === 'shape') node.innerHTML = renderShapeHTML(el);
  if (opts.mode === 'present') {
    node.dataset.anim = el.anim || 'none';
    node.dataset.step = el.step || 0;
  }
  return node;
}

function renderSlideDOM(slide, opts) {
  opts = opts || {};
  const wrap = document.createElement('div');
  wrap.className = 'slide bg-' + (slide.bg || 'paper') + (opts.className ? ' ' + opts.className : '');
  wrap.dataset.slideId = slide.id;
  (slide.elements || []).forEach(function (el) { wrap.appendChild(renderElementDOM(el, slide, opts)); });
  return wrap;
}

function setChartNodeValues(node, el, values, sweep) {
  const wrap = node.querySelector('.chart-svg-wrap');
  if (!wrap) return;
  wrap.innerHTML = primitivesToSVGString(chartGeometry(el, values, { sweep: sweep === undefined ? 1 : sweep }), el.w, el.h);
}