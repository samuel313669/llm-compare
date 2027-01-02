// 通用界面控件：可拖拽数值框、向量、颜色、下拉、文本与指针拖动助手
import { rgbToHex, hexToRgb } from '../core/util.js';

export function fmtNum(v, digits = 2) {
  if (!Number.isFinite(v)) v = 0;
  if (digits <= 0) return String(Math.round(v));
  const s = Number(v.toFixed(digits));
  return String(s);
}

export function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

export function clearNode(n) { while (n.firstChild) n.removeChild(n.firstChild); }

// 通用指针拖动：onStart(e, info) 可返回 false 取消；onMove(dx, dy, e)；onEnd(dx, dy, e, moved)
export function dragPointer(handle, onStart, onMove, onEnd) {
  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 1) return;
    const startX = e.clientX, startY = e.clientY;
    let started = true, moved = false, ended = false;
    const info = { startX, startY, button: e.button, el: handle };
    if (onStart) started = onStart(e, info) !== false;
    if (started === false) return;
    try { handle.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
    const move = (ev) => {
      const dx = ev.clientX - startX, dy = ev.clientY - startY;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) moved = true;
      if (onMove) onMove(dx, dy, ev, info);
    };
    const up = (ev) => {
      if (ended) return; ended = true;
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      const dx = ev.clientX - startX, dy = ev.clientY - startY;
      if (onEnd) onEnd(dx, dy, ev, moved, info);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  });
}

// 数值输入框：单击输入、左右拖动微调（Shift ×10，Alt ×0.1）
export function numField(opts = {}) {
  const {
    value = 0, min = -Infinity, max = Infinity, step = 1, digits = 2, tag = '', title = '',
    disabled = false, onLive = null, onCommit = null, scrubSensitivity = null, fieldWidth = null
  } = opts;
  const wrap = el('div', 'num-field');
  if (fieldWidth) wrap.style.flex = fieldWidth;
  if (title) wrap.title = title;
  if (tag) { const t = el('span', 'dim-tag'); t.textContent = tag; wrap.appendChild(t); }
  const input = el('input');
  input.type = 'text';
  input.spellcheck = false;
  input.autocomplete = 'off';
  input.value = fmtNum(value, digits);
  input.disabled = !!disabled;
  if (disabled) wrap.style.opacity = '0.5';
  wrap.appendChild(input);
  const clampV = (v) => Math.min(max, Math.max(min, v));
  const roundV = (v) => { const p = Math.pow(10, Math.max(0, Math.min(6, digits + 2))); return Math.round(v * p) / p; };

  let lastCommitted = value;
  const commit = (v, live) => {
    v = clampV(roundV(v));
    if (live) { if (onLive) onLive(v); }
    else { lastCommitted = v; if (onCommit) onCommit(v); else if (onLive) onLive(v); }
    return v;
  };
  input.addEventListener('focus', () => { setTimeout(() => input.select(), 0); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); const v = parseFloat(input.value); if (Number.isFinite(v)) commit(v, false); input.blur(); }
    else if (e.key === 'Escape') { input.value = fmtNum(value, digits); input.blur(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const cur = parseFloat(input.value); const base = Number.isFinite(cur) ? cur : value;
      const mul = e.shiftKey ? 10 : (e.altKey ? 0.1 : 1);
      const v = commit(base + (e.key === 'ArrowUp' ? 1 : -1) * step * mul, false);
      input.value = fmtNum(v, digits);
    }
  });
  input.addEventListener('blur', () => {
    const v = parseFloat(input.value);
    if (Number.isFinite(v) && Math.abs(v - lastCommitted) > 1e-9) { lastCommitted = clampV(roundV(v)); if (onCommit) onCommit(lastCommitted); else if (onLive) onLive(lastCommitted); }
    else input.value = fmtNum(lastCommitted, digits);
  });
  // 拖动微调
  let scrubbing = false, scrubbed = false, startX = 0, startVal = value;
  wrap.addEventListener('pointerdown', (e) => {
    if (disabled || e.button !== 0) return;
    if (document.activeElement === input) return; // 已聚焦时允许正常选中文字
    startX = e.clientX; startVal = value;
    scrubbing = true; scrubbed = false;
    const pid = e.pointerId;
    const onMv = (ev) => {
      const dx = ev.clientX - startX;
      if (!scrubbed && Math.abs(dx) < 4) return;
      if (!scrubbed) { scrubbed = true; input.blur(); try { wrap.setPointerCapture(pid); } catch (err) { /* */ } }
      ev.preventDefault();
      const mul = ev.shiftKey ? 10 : (ev.altKey ? 0.1 : 1);
      const sens = scrubSensitivity != null ? scrubSensitivity : step / 2;
      const v = commit(startVal + dx * sens * mul, true);
      input.value = fmtNum(v, digits);
    };
    const onUp = (ev) => {
      if (!scrubbing) return; scrubbing = false;
      wrap.removeEventListener('pointermove', onMv);
      wrap.removeEventListener('pointerup', onUp);
      wrap.removeEventListener('pointercancel', onUp);
      if (scrubbed) {
        const v = parseFloat(input.value); if (Number.isFinite(v)) commit(v, false);
      } else {
        input.focus();
      }
    };
    wrap.addEventListener('pointermove', onMv);
    wrap.addEventListener('pointerup', onUp);
    wrap.addEventListener('pointercancel', onUp);
  });
  return wrap;
}

export function vecField(opts = {}) {
  const { values = [0, 0], dims = 2, tags = ['X', 'Y', 'Z'], digits = 2, step = 1, min = -Infinity, max = Infinity, onLive, onCommit, disabled } = opts;
  const row = el('div', 'p-ctrl');
  for (let i = 0; i < dims; i++) {
    const nf = numField({
      value: values[i] ?? 0, tag: tags[i] || '', digits, step, min, max, disabled,
      onLive: (v) => { const a = values.slice(); if (a.length < dims) while (a.length < dims) a.push(0); a[i] = v; if (onLive) onLive(a, i); },
      onCommit: (v) => { const a = values.slice(); if (a.length < dims) while (a.length < dims) a.push(0); a[i] = v; if (onCommit) onCommit(a, i); }
    });
    row.appendChild(nf);
  }
  return row;
}

export function colorField(opts = {}) {
  const { value = [1, 1, 1, 1], onLive, onCommit, showAlpha = true } = opts;
  const row = el('div', 'color-field');
  const chip = el('input', 'color-chip'); chip.type = 'color';
  const rgb = [value[0] ?? 1, value[1] ?? 1, value[2] ?? 1].map(v => Math.max(0, Math.min(1, v)));
  chip.value = rgbToHex(rgb);
  row.appendChild(chip);
  const hex = el('input', 'color-hex'); hex.type = 'text'; hex.spellcheck = false; hex.value = rgbToHex(rgb);
  row.appendChild(hex);
  const out = [value[0] ?? 1, value[1] ?? 1, value[2] ?? 1, value[3] ?? 1];
  chip.addEventListener('input', () => { const c = hexToRgb(chip.value); out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; hex.value = chip.value; if (onLive) onLive(out.slice()); });
  chip.addEventListener('change', () => { const c = hexToRgb(chip.value); out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; hex.value = chip.value; if (onCommit) onCommit(out.slice()); });
  hex.addEventListener('keydown', (e) => { if (e.key === 'Enter') hex.blur(); });
  hex.addEventListener('blur', () => {
    let s = hex.value.trim(); if (!s.startsWith('#')) s = '#' + s;
    if (/^#[0-9a-fA-F]{6}$/.test(s)) { const c = hexToRgb(s); const nv = [c[0], c[1], c[2], out[3]]; hex.value = s.toLowerCase(); chip.value = s.toLowerCase(); if (onCommit) onCommit(nv); }
    else hex.value = chip.value;
  });
  if (showAlpha) {
    const a = numField({ value: out[3], min: 0, max: 1, step: 0.01, digits: 2, title: 'Alpha', onLive: (v) => { out[3] = v; if (onLive) onLive(out.slice()); }, onCommit: (v) => { out[3] = v; if (onCommit) onCommit(out.slice()); } });
    a.classList.add('color-alpha'); a.style.flex = '0 0 44px';
    row.appendChild(a);
  }
  return row;
}

export function selectField(opts = {}) {
  const { value = '', options = [], onChange, cls = 'sel-inp', title = '' } = opts;
  const sel = el('select', cls);
  if (title) sel.title = title;
  for (const o of options) {
    const opt = el('option');
    opt.value = String(o.value);
    opt.textContent = o.label;
    if (String(o.value) === String(value)) opt.selected = true;
    sel.appendChild(opt);
  }
  sel.addEventListener('change', () => { if (onChange) onChange(sel.value); });
  return sel;
}

export function checkField(opts = {}) {
  const { checked = false, onChange, label = '', title = '' } = opts;
  const wrap = el('label', 'chk-pill');
  if (title) wrap.title = title;
  const inp = el('input'); inp.type = 'checkbox'; inp.checked = !!checked;
  inp.addEventListener('change', () => { if (onChange) onChange(inp.checked); });
  wrap.appendChild(inp);
  if (label) { const s = el('span'); s.textContent = label; wrap.appendChild(s); }
  return wrap;
}

export function textInput(opts = {}) {
  const { value = '', onChange, placeholder = '', cls = 'inp', multiline = false, rows = 2 } = opts;
  const inp = el(multiline ? 'textarea' : 'input', cls);
  if (multiline) { inp.rows = rows; inp.value = value; } else { inp.type = 'text'; inp.value = value; }
  if (placeholder) inp.placeholder = placeholder;
  inp.spellcheck = false;
  const fire = () => { if (onChange) onChange(inp.value); };
  if (multiline) { inp.addEventListener('change', fire); }
  else {
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.value = value; inp.blur(); } });
    inp.addEventListener('blur', () => { if (inp.value !== value) fire(); });
  }
  return inp;
}

export function pillBtn(label, title, onClick, cls = '') {
  const b = el('button', 'pill-btn ' + cls);
  b.type = 'button';
  if (title) b.title = title;
  b.textContent = label;
  b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (onClick) onClick(e); });
  return b;
}

export function miniBtn(label, title, onClick, cls = '') {
  const b = el('button', 'mini-btn ' + cls);
  b.type = 'button';
  if (title) b.title = title;
  b.innerHTML = label;
  b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (onClick) onClick(e); });
  return b;
}