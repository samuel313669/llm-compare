/* ---------- Core helpers, icons, formatters, date maths ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const esc = (value) => String(value == null ? '' : value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const round = (v, digits = 0) => {
  const p = Math.pow(10, digits);
  return Math.round((v + Number.EPSILON) * p) / p;
};
const sum = (arr, fn) => arr.reduce((acc, item) => acc + (fn ? fn(item) : item), 0);
const unique = (arr) => Array.from(new Set(arr));
const deepClone = (obj) => JSON.parse(JSON.stringify(obj));
const debounce = (fn, ms = 80) => {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
};

/* Deterministic PRNG */
function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function rngFor(seed) { return mulberry32(hashStr(String(seed))); }
function pickWeighted(rng, items, weights) {
  const total = sum(weights);
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}
function weightedKey(rng, weights) {
  const keys = Object.keys(weights);
  return pickWeighted(rng, keys, keys.map((k) => weights[k]));
}

/* Icons — inline SVG, no external assets */
const ICONS = {
  logo: '<rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor" stroke="none"/><path d="M7.5 15.5V11M12 15.5V8M16.5 15.5v-3" stroke="var(--logo-ink)" stroke-width="2.1" stroke-linecap="round"/>',
  cart: '<path d="M4 5h2l1.6 9.2a2 2 0 0 0 2 1.7h7.8a2 2 0 0 0 2-1.6L21 8H7"/><circle cx="10" cy="19.5" r="1"/><circle cx="17.5" cy="19.5" r="1"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2.5"/><path d="M9 2.8v3.2M15 2.8v3.2M9 18v3.2M15 18v3.2M2.8 9H6M2.8 15H6M18 9h3.2M18 15h3.2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/>',
  car: '<path d="M4 15.5V12l2.3-4.6A2 2 0 0 1 8.1 6.3h7.8a2 2 0 0 1 1.8 1.1L20 12v3.5"/><path d="M3.5 12h17v4.2h-17z"/><circle cx="7.5" cy="17.2" r="1.7"/><circle cx="16.5" cy="17.2" r="1.7"/><path d="M6.2 12l1.2-2.4h9.2l1.2 2.4"/>',
  upload: '<path d="M12 16V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  download: '<path d="M12 4v12M7.5 11.5 12 16l4.5-4.5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/>',
  moon: '<path d="M20 15.2A8.2 8.2 0 0 1 8.8 4 8.4 8.4 0 1 0 20 15.2Z"/>',
  table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15"/>',
  edit: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="M13.8 8.2l2.9 2.9"/>',
  play: '<path d="M8 5.5v13l10.5-6.5L8 5.5Z" fill="currentColor" stroke="none"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m16 16 4.3 4.3"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M7.5 3v4M16.5 3v4M3.5 9.5h17"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronLeft: '<path d="m14.5 6-6 6 6 6"/>',
  chevronRight: '<path d="m9.5 6 6 6-6 6"/>',
  arrowUp: '<path d="M12 19V5M6.5 10.5 12 5l5.5 5.5"/>',
  arrowDown: '<path d="M12 5v14M6.5 13.5 12 19l5.5-5.5"/>',
  arrowUpRight: '<path d="M7 17 17 7M8 7h9v9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  grip: '<circle cx="9" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1.2" fill="currentColor" stroke="none"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7M10 10.5v5.5M14 10.5v5.5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 6.5"/>',
  note: '<path d="M5 4.5h14v11l-4 4H5v-15Z"/><path d="M15 19.5v-4h4M8.5 9h7M8.5 12.5h4"/>',
  reset: '<path d="M4.5 10a7.8 7.8 0 1 1 1.8 8"/><path d="M4 5v5.5h5.5"/>',
  sort: '<path d="M8 5v14M4.5 8.5 8 5l3.5 3.5M16 19V5M12.5 15.5 16 19l3.5-3.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.2"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  columns: '<rect x="3.5" y="4.5" width="7" height="15" rx="1.5"/><rect x="13.5" y="4.5" width="7" height="15" rx="1.5"/>',
  expand: '<path d="M9 4.5H4.5V9M15 4.5h4.5V9M9 19.5H4.5V15M15 19.5h4.5V15"/>',
  bag: '<path d="M5.5 8h13l-1 11.5h-11L5.5 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
  wallet: '<rect x="3.5" y="6" width="17" height="13" rx="2.5"/><path d="M3.5 10h17M16 14.5h2"/>',
  percent: '<path d="M6 18 18 6"/><circle cx="7.5" cy="7.5" r="2"/><circle cx="16.5" cy="16.5" r="2"/>',
  return: '<path d="M9 7 4.5 11.5 9 16"/><path d="M5 11.5h8.5a5.5 5.5 0 0 1 0 11H11"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0"/><path d="M16 5.3a3.2 3.2 0 0 1 0 5.4M17 14.6a5 5 0 0 1 3.5 4.9"/>',
  seat: '<path d="M6.5 4.5v9.5h9.5"/><path d="M6.5 14h9l1.5 5.5H8.2L6.5 14Z"/><path d="M18 5v6"/>',
  gauge: '<path d="M4.5 16.5a8 8 0 1 1 15 0"/><path d="m12 14 3.8-4.5"/><circle cx="12" cy="14.5" r="1.3"/>',
  truck: '<path d="M3.5 6.5h10v9h-10zM13.5 9.5h4l3 3v3h-7z"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  layers: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5 12 4Z"/><path d="m4.5 12.5 7.5 4 7.5-4M4.5 16.5l7.5 4 7.5-4"/>',
  command: '<path d="M9 7.5A2.5 2.5 0 1 0 6.5 10H9V7.5ZM15 7.5A2.5 2.5 0 1 1 17.5 10H15V7.5ZM9 16.5A2.5 2.5 0 1 1 6.5 14H9v2.5ZM15 16.5a2.5 2.5 0 1 0 2.5-2.5H15v2.5Z"/><rect x="9" y="9.5" width="6" height="5" rx="1"/>',
  drag: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>'
};
function icon(name, size = 18, cls = '') {
  const body = ICONS[name] || ICONS.info;
  return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

/* ---------- Date helpers (UTC to avoid locale drift) ---------- */
const DAY_MS = 86400000;
const pad2 = (n) => String(n).padStart(2, '0');
function isValidISODate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
function parseISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function toISO(dt) {
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}
function addDays(iso, n) {
  const dt = parseISO(iso);
  dt.setUTCDate(dt.getUTCDate() + n);
  return toISO(dt);
}
function daysInMonth(year, month0) {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}
function addMonths(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + n, 1));
  const day = Math.min(d, daysInMonth(dt.getUTCFullYear(), dt.getUTCMonth()));
  dt.setUTCDate(day);
  return toISO(dt);
}
function addYears(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const day = Math.min(d, daysInMonth(y + n, m - 1));
  return `${String(y + n).padStart(4, '0')}-${pad2(m)}-${pad2(day)}`;
}
function diffDays(a, b) {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / DAY_MS);
}
function monthDiff(a, b) {
  const da = parseISO(a), db = parseISO(b);
  return (db.getUTCFullYear() - da.getUTCFullYear()) * 12 + (db.getUTCMonth() - da.getUTCMonth());
}
function startOfMonth(iso) { return iso.slice(0, 7) + '-01'; }
function endOfMonth(iso) {
  const [y, m] = iso.split('-').map(Number);
  return `${y}-${pad2(m)}-${pad2(daysInMonth(y, m - 1))}`;
}
function startOfQuarter(iso) {
  const [y, m] = iso.split('-').map(Number);
  const qm = Math.floor((m - 1) / 3) * 3 + 1;
  return `${y}-${pad2(qm)}-01`;
}
function quarterOf(iso) {
  const [y, m] = iso.split('-').map(Number);
  const q = Math.floor((m - 1) / 3) + 1;
  const start = startOfQuarter(iso);
  return { year: y, q, key: `${y}-Q${q}`, start, end: addDays(addMonths(start, 3), -1), label: `${y} Q${q}`, short: `${y} Q${q}` };
}
function weekStart(iso) {
  const dow = (parseISO(iso).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(iso, -dow);
}
function weekdayIndex(iso) { return (parseISO(iso).getUTCDay() + 6) % 7; } // Mon 0 .. Sun 6
function monthShortCN(iso) { const [, m] = iso.split('-').map(Number); return `${m}月`; }
function dateShort(iso) { return `${iso.slice(5, 7)}/${iso.slice(8, 10)}`; }
function dateLongCN(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${y}年${m}月${d}日`;
}
function monthLongCN(ym) {
  const [y, m] = ym.split('-').map(Number);
  return `${y}年${m}月`;
}
function timeBucketFor(iso, gran) {
  if (gran === 'week') {
    const start = weekStart(iso), end = addDays(start, 6);
    return { key: start, start, end, label: `${dateShort(start)}周`, full: `${dateLongCN(start)}–${dateShort(end)} 当周`, short: dateShort(start) };
  }
  if (gran === 'month') {
    const start = startOfMonth(iso), end = endOfMonth(iso), key = start.slice(0, 7);
    return { key, start, end, label: `${key.slice(2, 4)}/${key.slice(5, 7)}`, full: monthLongCN(key), short: key };
  }
  if (gran === 'quarter') {
    const q = quarterOf(iso);
    return { key: q.key, start: q.start, end: q.end, label: q.label, full: q.label, short: q.key };
  }
  return { key: iso, start: iso, end: iso, label: dateShort(iso), full: dateLongCN(iso), short: iso };
}
function monthRange(startISO, endISO) {
  const out = [];
  let cur = startOfMonth(startISO), guard = 0;
  const end = startOfMonth(endISO);
  while (cur <= end && guard++ < 600) {
    out.push(cur.slice(0, 7));
    cur = addMonths(cur, 1);
  }
  return out;
}
function quarterRange(startISO, endISO) {
  const out = [];
  let cur = startOfQuarter(startISO), guard = 0;
  const end = startOfQuarter(endISO);
  while (cur <= end && guard++ < 200) {
    out.push(cur);
    cur = addMonths(cur, 3);
  }
  return out;
}

/* ---------- Number & value formatting ---------- */
function fmtCurrency(value, currency = 'USD', compact = false) {
  if (!isFinite(value)) return '—';
  const sign = value < 0 ? '−' : '';
  const v = Math.abs(value);
  if (currency === 'CNY') {
    if (compact) {
      if (v >= 1e8) return `${sign}¥${(v / 1e8).toFixed(2)}亿`;
      if (v >= 1e4) return `${sign}¥${(v / 1e4).toFixed(v >= 1e6 ? 1 : 2)}万`;
      return `${sign}¥${Math.round(v).toLocaleString('en-US')}`;
    }
    const dec = v < 1000 && Math.round(v) !== v ? 2 : 0;
    return `${sign}¥${v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
  }
  if (compact) {
    if (v >= 1e9) return `${sign}$${(v / 1e9).toFixed(2)}B`;
    if (v >= 1e6) return `${sign}$${(v / 1e6).toFixed(v >= 1e8 ? 1 : 2)}M`;
    if (v >= 1e3) return `${sign}$${(v / 1e3).toFixed(v >= 1e5 ? 1 : 2)}K`;
    return `${sign}$${v.toFixed(v < 100 && v % 1 !== 0 ? 2 : 0)}`;
  }
  const dec = v < 1000 && Math.round(v) !== v ? 2 : 0;
  return `${sign}$${v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
}
function fmtInt(value, compact = false) {
  if (!isFinite(value)) return '—';
  const sign = value < 0 ? '−' : '';
  const v = Math.abs(value);
  if (compact) {
    if (v >= 1e8) return `${sign}${(v / 1e8).toFixed(2)}亿`;
    if (v >= 1e4) return `${sign}${(v / 1e4).toFixed(v >= 1e6 ? 1 : 2)}万`;
    return `${sign}${Math.round(v).toLocaleString('en-US')}`;
  }
  return `${sign}${Math.round(v).toLocaleString('en-US')}`;
}
function fmtDecimal(value, digits = 1) {
  if (!isFinite(value)) return '—';
  return Number(value).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
function fmtValue(value, format, opts = {}) {
  if (value == null || !isFinite(value)) return '—';
  const kind = typeof format === 'string' ? format : (format && format.format) || 'number';
  const compact = !!opts.compact;
  const currency = opts.currency || (format && format.currency) || 'USD';
  if (kind === 'currency') return fmtCurrency(value, currency, compact);
  if (kind === 'int') return fmtInt(value, compact);
  if (kind === 'percent') return `${value < 0 ? '−' : ''}${Math.abs(value).toFixed(1)}%`;
  if (kind === 'days') return `${value.toFixed(1)} 天`;
  if (kind === 'nps') return value.toFixed(1);
  if (kind === 'decimal') return fmtDecimal(value, opts.digits == null ? 1 : opts.digits);
  return compact ? fmtInt(value, true) : fmtDecimal(value, 2);
}
function fmtSignedPct(pct) {
  const s = pct > 0 ? '+' : pct < 0 ? '−' : '';
  return `${s}${Math.abs(pct).toFixed(1)}%`;
}
function sharePct(part, total) { return total ? (part / total) * 100 : 0; }

/* Smooth path through points using Catmull-Rom → cubic Bézier */
function smoothPath(points, tension = 0.9) {
  if (!points.length) return '';
  if (points.length === 1) return `M${points[0].x},${points[0].y}`;
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const c1x = p1.x + ((p2.x - p0.x) / 6) * tension;
    const c1y = p1.y + ((p2.y - p0.y) / 6) * tension;
    const c2x = p2.x - ((p3.x - p1.x) / 6) * tension;
    const c2y = p2.y - ((p3.y - p1.y) / 6) * tension;
    d += ` C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${p2.x.toFixed(2)},${p2.y.toFixed(2)}`;
  }
  return d;
}
function niceTicks(min, max, count = 4) {
  if (min === max) { const pad = Math.abs(min) * 0.1 || 1; min -= pad; max += pad; }
  const span = max - min;
  const rawStep = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step * 0.001; v += step) ticks.push(round(v, 10));
  return { min: lo, max: hi, step, ticks };
}
function axisFmt(v, format, currency) {
  const kind = typeof format === 'string' ? format : (format && format.format) || 'number';
  if (kind === 'currency') return fmtCurrency(v, currency, true);
  if (kind === 'percent') return `${Math.round(v)}%`;
  if (kind === 'int' || kind === 'number') return fmtInt(v, true);
  if (kind === 'days') return `${Math.round(v)}d`;
  return fmtDecimal(v, Math.abs(v) < 10 ? 1 : 0);
}