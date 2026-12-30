/* ============================================================
   00 · Utilities, constants, icons
   ============================================================ */
'use strict';

const STAGE_W = 1280;
const STAGE_H = 720;
const GRID_SIZE = 8;
const SNAP_THRESHOLD = 6;
const STORAGE_KEY = 'slidecraft-studio-deck-v1';

const U = {
  uid(prefix) {
    return (prefix || 'el') + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  },
  clamp(v, min, max) { return Math.max(min, Math.min(max, v)); },
  lerp(a, b, t) { return a + (b - a) * t; },
  round(v, p) { const m = Math.pow(10, p || 0); return Math.round(v * m) / m; },
  easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
  easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); },
  easeOutQuart(t) { return 1 - Math.pow(1 - t, 4); },
  clone(obj) { return JSON.parse(JSON.stringify(obj)); },
  esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },
  formatNumber(v, decimals) {
    const d = Math.max(0, Math.min(4, Number(decimals) || 0));
    const n = Number(v);
    if (!isFinite(n)) return '0';
    const fixed = Math.abs(n).toFixed(d).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (n < 0 ? '-' : '') + fixed;
  },
  compactNumber(v) {
    const n = Number(v) || 0;
    if (Math.abs(n) >= 1000000) return U.trimNum(n / 1000000) + 'M';
    if (Math.abs(n) >= 1000) return U.trimNum(n / 1000) + 'k';
    return U.trimNum(n);
  },
  trimNum(v) {
    return String(Math.round(v * 100) / 100);
  },
  debounce(fn, wait) {
    let timer = null;
    return function () {
      const args = arguments, ctx = this;
      clearTimeout(timer);
      timer = setTimeout(function () { timer = null; fn.apply(ctx, args); }, wait);
    };
  },
  hexToRgb(hex) {
    let h = String(hex || '').trim();
    if (!h) return null;
    if (h.charAt(0) === '#') h = h.slice(1);
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  },
  rgbToHex(r, g, b) {
    const f = function (x) { return Math.round(U.clamp(x, 0, 255)).toString(16).padStart(2, '0'); };
    return '#' + f(r) + f(g) + f(b);
  },
  mixHex(a, b, t) {
    const ca = U.hexToRgb(a), cb = U.hexToRgb(b);
    if (!ca || !cb) return t < 0.5 ? a : b;
    return U.rgbToHex(U.lerp(ca.r, cb.r, t), U.lerp(ca.g, cb.g, t), U.lerp(ca.b, cb.b, t));
  }
};

/* ---------- icons (inline SVG, zero external assets) ---------- */
const ICONS = {
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v1"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0-6 6v1"/>',
  download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 19h16"/>',
  upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 19h16"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5-8 8"/>',
  play: '<polygon points="7 4 21 12 7 20 7 4" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
  text: '<path d="M5 6V4h14v2"/><path d="M12 4v16"/><path d="M9 20h6"/>',
  kpi: '<path d="M7 4v16M17 4v16M4 8h16M4 16h16"/>',
  chart: '<path d="M3 21h18"/><rect x="5" y="11" width="3.5" height="7" rx="1"/><rect x="10.2" y="6" width="3.5" height="12" rx="1"/><rect x="15.5" y="14" width="3.5" height="4" rx="1"/>',
  code: '<path d="m8 7-5 5 5 5"/><path d="m16 7 5 5-5 5"/><path d="m13.5 4-3 16"/>',
  shape: '<rect x="4" y="4" width="10" height="10" rx="2"/><circle cx="16" cy="16" r="4.5"/>',
  arrow: '<path d="M4 12h15"/><path d="m13 6 6 6-6 6"/>',
  'align-left': '<path d="M4 5v14"/><path d="M8 8h11M8 12h8M8 16h12"/>',
  'align-hcenter': '<path d="M12 4v16"/><path d="M6 8h12M8 12h8M5 16h14"/>',
  'align-right': '<path d="M20 5v14"/><path d="M5 8h11M8 12h8M4 16h12"/>',
  'align-top': '<path d="M4 4h16"/><path d="M8 8v11M12 8v8M16 8v12"/>',
  'align-vcenter': '<path d="M4 12h16"/><path d="M8 6v12M12 8v8M16 5v14"/>',
  'align-bottom': '<path d="M4 20h16"/><path d="M8 5v11M12 8v8M16 4v12"/>',
  'dist-h': '<path d="M4 4v16M20 4v16"/><rect x="9" y="8" width="6" height="8" rx="1"/>',
  'dist-v': '<path d="M4 4h16M4 20h16"/><rect x="8" y="9" width="8" height="6" rx="1"/>',
  front: '<path d="M12 20V9"/><path d="m7 13 5-5 5 5"/><path d="M5 4h14"/>',
  forward: '<path d="M12 19V6"/><path d="m7 11 5-5 5 5"/>',
  backward: '<path d="M12 5v13"/><path d="m7 13 5 5 5-5"/>',
  back: '<path d="M12 4v11"/><path d="m7 11 5 5 5-5"/><path d="M5 20h14"/>',
  snap: '<path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4z"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  'chevron-left': '<path d="m14 6-6 6 6 6"/>',
  'chevron-right': '<path d="m10 6 6 6-6 6"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  laser: '<circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>',
  pen: '<path d="m4 20 4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10z"/><path d="m14 7 3 3"/>',
  eraser: '<path d="m7 18-3-3 9-9a2 2 0 0 1 3 0l3 3a2 2 0 0 1 0 3l-6 6z"/><path d="M10 18h10"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5"/><path d="M9 2h6"/>',
  notes: '<path d="M4 5h16v11H8l-4 3z"/><path d="M8 9h8M8 12h5"/>',
  overview: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  alert: '<path d="M12 4 3 20h18z"/><path d="M12 10v4M12 17h.01"/>',
  reset: '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v5h5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  textleft: '<path d="M4 6h16M4 10h10M4 14h16M4 18h8"/>',
  textcenter: '<path d="M4 6h16M7 10h10M4 14h16M8 18h8"/>',
  textright: '<path d="M4 6h16M10 10h10M4 14h16M12 18h8"/>'
};

U.icon = function (name, size, strokeWidth) {
  const s = size || 16;
  const sw = strokeWidth || 1.8;
  return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
};

/* ---------- Theme-aware color helpers ---------- */
U._colorCache = {};
U.resetColorCache = function () { U._colorCache = {}; };
U.isHex = function (c) { return typeof c === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c); };
U.colorCss = function (c) {
  if (!c || c === 'none' || c === 'transparent') return 'transparent';
  if (U.isHex(c)) return c;
  if (/^(rgb|hsl)/.test(c)) return c;
  return 'var(--t-' + c + ')';
};
U.resolveColor = function (c) {
  if (!c || c === 'none' || c === 'transparent') return 'transparent';
  if (U.isHex(c) || /^(rgb|hsl)/.test(c)) return c;
  let v = U._colorCache[c];
  if (!v) {
    v = getComputedStyle(document.documentElement).getPropertyValue('--t-' + c).trim();
    if (!v) v = '#808080';
    U._colorCache[c] = v;
  }
  return v;
};
U.fontCss = function (family) {
  const f = family === 'display' ? '--font-display' : family === 'mono' ? '--font-mono' : '--font-body';
  return 'var(' + f + ')';
};
U.resolveFont = function (family) {
  const f = family === 'display' ? '--font-display' : family === 'mono' ? '--font-mono' : '--font-body';
  return getComputedStyle(document.documentElement).getPropertyValue(f).trim() || 'sans-serif';
};
U.shadowCss = function (kind) {
  return 'var(--' + (kind === 'float' ? 'shadow-float' : 'shadow-card') + ')';
};
U.resolveShadowColor = function () {
  const th = document.documentElement.getAttribute('data-theme');
  if (th === 'space') return 'rgba(0,0,0,0.65)';
  if (th === 'sand') return 'rgba(70,48,24,0.30)';
  return 'rgba(20,20,20,0.24)';
};