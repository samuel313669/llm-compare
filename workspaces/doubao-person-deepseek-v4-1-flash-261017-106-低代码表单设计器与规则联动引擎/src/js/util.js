/* ============================================================
   通用工具函数
   ============================================================ */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

let _uidSeq = 0;
function uid(prefix = 'id') {
  _uidSeq += 1;
  return `${prefix}_${Date.now().toString(36).slice(-4)}${_uidSeq.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

const pad2 = (n) => String(n).padStart(2, '0');

function formatDateTime(d = new Date()) {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const oh = pad2(Math.floor(Math.abs(off) / 60));
  const om = pad2(Math.abs(off) % 60);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}${sign}${oh}:${om}`;
}

function formatTimeShort(d = new Date()) {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function formatMoney(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return '0.00';
  return num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatNumber(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return '';
  if (Number.isInteger(num)) return String(num);
  return String(Math.round(num * 100) / 100);
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function debounce(fn, wait = 200) {
  let timer = null;
  return function debounced(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}

function toNum(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (Array.isArray(v)) return v.length;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function isBlankValue(v) {
  if (v === undefined || v === null) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

function sanitizeNumber(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  const r = Math.round((n + Number.EPSILON) * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
}

function copyToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  } catch (e) { /* noop */ }
}

function downloadText(filename, text, mime = 'application/json;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 600);
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsText(file, 'utf-8');
  });
}

function safeFilename(name) {
  return String(name || 'formforge').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'formforge';
}

function insertTextAtCursor(textarea, text) {
  if (!textarea) return;
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? textarea.value.length;
  textarea.value = textarea.value.slice(0, start) + text + textarea.value.slice(end);
  const pos = start + text.length;
  textarea.selectionStart = textarea.selectionEnd = pos;
  textarea.focus();
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

/** 在表达式文本中替换标识符（跳过字符串字面量），用于字段 key 重命名级联 */
function replaceIdentifiersInExpr(expr, replacer) {
  let out = '';
  let i = 0;
  const src = String(expr || '');
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      while (j < src.length && src[j] !== quote) {
        if (src[j] === '\\') j += 2;
        else j += 1;
      }
      j = Math.min(j + 1, src.length);
      out += src.slice(i, j);
      i = j;
      continue;
    }
    if (/[A-Za-z_\u4e00-\u9fa5]/.test(ch)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_\u4e00-\u9fa5]/.test(src[j])) j++;
      const word = src.slice(i, j);
      const next = replacer(word, src, i, j);
      out += next;
      i = j;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function makeExcerpt(str, max = 32) {
  const s = String(str ?? '').replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

/** JSON 语法着色（返回带 span 的 HTML 字符串），用于 Schema 源码态与提交凭证弹窗 */
function highlightJSON(text) {
  const src = String(text ?? '');
  let out = '';
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < src.length) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '"') break;
        j += 1;
      }
      const end = Math.min(j + 1, src.length);
      const raw = src.slice(i, end);
      let k = end;
      while (k < src.length && /\s/.test(src[k])) k += 1;
      const isKey = src[k] === ':';
      out += `<span class="tok-${isKey ? 'key' : 'str'}">${esc(raw)}</span>`;
      i = end;
      continue;
    }
    if (ch === '-' || (ch >= '0' && ch <= '9')) {
      const m = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(src.slice(i));
      if (m) {
        out += `<span class="tok-num">${esc(m[0])}</span>`;
        i += m[0].length;
        continue;
      }
    }
    if (src.startsWith('true', i) && !/[A-Za-z0-9_]/.test(src[i + 4] || '')) {
      out += `<span class="tok-bool">true</span>`;
      i += 4;
      continue;
    }
    if (src.startsWith('false', i) && !/[A-Za-z0-9_]/.test(src[i + 5] || '')) {
      out += `<span class="tok-bool">false</span>`;
      i += 5;
      continue;
    }
    if (src.startsWith('null', i) && !/[A-Za-z0-9_]/.test(src[i + 4] || '')) {
      out += `<span class="tok-null">null</span>`;
      i += 4;
      continue;
    }
    if ('{}[],:'.includes(ch)) {
      out += `<span class="tok-punc">${esc(ch)}</span>`;
      i += 1;
      continue;
    }
    out += esc(ch);
    i += 1;
  }
  return out;
}