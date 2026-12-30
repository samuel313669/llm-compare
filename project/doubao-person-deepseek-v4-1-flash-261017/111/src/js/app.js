/* ============================================================================
 * SliceFlow 3D — app.js
 * UI controller: model presets, hand-drawn extrusion modal, parameter binding,
 * G-Code virtualized viewer + editor, playback transport, dual sliders,
 * download and custom canvas board.
 * ========================================================================== */

import {
  PRESET_META, buildPresetModel, buildCustomModel, validateCustomPolygon,
} from './geometry.js';
import { parseGcode, validateGcodeText, findMoveForLine } from './gcode.js';
import {
  sliceModel, DEFAULT_PARAMS, PARAM_DEFS, INFILL_PATTERNS, normalizeParams,
} from './slicer.js';
import { Viewport, gcodeToWorld } from './viewport.js';

const $ = (id) => document.getElementById(id);
const SF_ROW_H = 17;

const SF_ICONS = {
  bracket: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M6 27V6h11v7h5v6h-5v8H6z"/><circle cx="11" cy="11" r="1.5" fill="currentColor" stroke="none"/><circle cx="11" cy="16" r="1.5" fill="currentColor" stroke="none"/><circle cx="11" cy="22" r="1.5" fill="currentColor" stroke="none"/></svg>',
  vase: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M12.5 4h7c-.7 2.3-1 4-.5 5.4 2.9 3 4.2 7 3.1 10.5-.7 2.3-1.7 4.5-1.7 8.1h-8.8c0-3.6-1-5.8-1.7-8.1-1.1-3.5.2-7.5 3.1-10.5.5-1.4.2-3.1-.5-5.4z"/><ellipse cx="16" cy="4" rx="3.5" ry="1.1"/><path d="M13.8 17.5c1.3 1.2 3.1 1.2 4.4 0"/></svg>',
  pyramid: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M4 27h24v-4.2h-4.2v-4.2h-4.2v-4.2h-3.2V9h-3.2v5.4H9v4.2H4.8V23H4z"/><path d="M6 27h20" opacity=".55"/></svg>',
  gear: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="16" cy="16" r="6.2"/><circle cx="16" cy="16" r="2.3"/><path d="M16 4.2v3.6M16 24.2v3.6M4.2 16h3.6M24.2 16h3.6M7.6 7.6l2.6 2.6M21.8 21.8l2.6 2.6M24.4 7.6l-2.6 2.6M10.2 21.8l-2.6 2.6" stroke-width="2.4"/></svg>',
  custom: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M5 25l1.5-5 10-10 4.5 4.5-10 10L5 25z"/><path d="M16.5 10l3.2-3.2 4.5 4.5-3.2 3.2M7 21.5l3.5 3.5"/></svg>',
};

const SF_PAT_ICONS = {
  grid: '<svg viewBox="0 0 26 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M2 5.2h22M2 10.8h22M8.5 2v12M17.5 2v12"/></svg>',
  honeycomb: '<svg viewBox="0 0 26 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><path d="M13 2.2l4.2 2.4v4.8L13 11.8l-4.2-2.4V4.6zM3 8.2l2.4-1.4 2.2 1.3M23 8.2l-2.4-1.4-2.2 1.3M13 11.8v2.4"/></svg>',
  triangles: '<svg viewBox="0 0 26 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><path d="M2.5 13L9.5 3l7 10zM13.5 13l4.8-6.6L23.5 13"/></svg>',
};

const SF_STATE = {
  modelId: 'bracket',
  customModel: null,
  models: {},
  model: null,
  params: normalizeParams(DEFAULT_PARAMS),
  slice: null,
  parsed: null,
  stats: null,
  layerCount: 0,
  editedText: null,
  parsedEdited: false,
  lastSliceMs: null,
  sliceSeq: 0,
  sliceTimer: null,
  follow: false,
  showTravel: true,
  lastDownload: null,
  currentLine: -1,
  lastFrame: 0,
  renderFrames: 0,
  ready: false,
  view: {
    layer: 0, progress: 1, moveIdx: 0, localT: 0, order: -1,
    time: 0, extruded: 0, playing: false, speed: 5,
  },
};

const SF_CODE = { total: 0, start: -1, end: -1, lines: [] };

const SF_DRAW = {
  points: [], hover: null, closed: false,
  canvas: null, ctx: null, dpr: 1,
  W: 540, PAD: 27, N: 18, CELL: 27,
};

let SF_VIEWPORT = null;
let SF_TOAST_TIMER = null;
let SF_EDIT_INFO_TIMER = null;

/* ------------------------------- helpers --------------------------------- */

function sfClamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function sfPad(n, len) { return String(Math.max(0, Math.floor(n))).padStart(len, '0'); }
function sfNum(n) { return Number(n).toLocaleString('en-US'); }
function sfEsc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function sfClock(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return `${sfPad(h, 2)}:${sfPad(m, 2)}:${sfPad(s, 2)}`;
}
function sfDurShort(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h > 0) return `${h}h ${sfPad(m, 2)}m`;
  if (m > 0) return `${m}m ${sfPad(s, 2)}s`;
  return `${s}s`;
}
function sfLen(mm) { return `${((mm || 0) / 1000).toFixed(2)} m`; }

function sfToast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(SF_TOAST_TIMER);
  SF_TOAST_TIMER = setTimeout(() => el.classList.remove('show'), 2600);
}

/* ---------------------------- parameter UI ------------------------------- */

function sfFormatParam(def, v) {
  if (def.percent) return `${Math.round(v * 100)}%`;
  if (def.key === 'layerHeight') return `${Number(v).toFixed(2)} mm`;
  if (def.key === 'wallCount') return `${v} 圈`;
  if (def.key === 'solidLayers') return `${v} 层`;
  if (def.key === 'nozzleTemp') return `${Math.round(v)} °C`;
  if (def.key === 'printSpeed') return `${Math.round(v)} mm/s`;
  return `${v}${def.unit || ''}`;
}

function sfUpdateParamUI() {
  const p = SF_STATE.params;
  for (const def of PARAM_DEFS) {
    const input = $('param-' + def.key);
    const out = $('val-' + def.key);
    if (!input) continue;
    const v = p[def.key];
    input.value = String(v);
    const r = sfClamp((v - def.min) / (def.max - def.min), 0, 1);
    input.style.setProperty('--fill', `${Math.round(r * 100)}%`);
    if (out) out.textContent = sfFormatParam(def, v);
  }
  document.querySelectorAll('#pattern-select .pat-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.pattern === p.infillPattern);
  });
}

function sfBuildParamControls() {
  $('param-list').innerHTML = PARAM_DEFS.map(def => `
    <div class="param-row">
      <div class="param-name"><b>${def.label}</b><em>${def.en}</em></div>
      <input type="range" id="param-${def.key}" data-param="${def.key}" min="${def.min}" max="${def.max}" step="${def.step}" value="${SF_STATE.params[def.key]}" aria-label="${def.label}">
      <output class="param-val" id="val-${def.key}"></output>
    </div>`).join('');
  $('pattern-select').innerHTML = INFILL_PATTERNS.map(p => `
    <button type="button" class="pat-btn" data-pattern="${p.id}" title="${p.label}">
      ${SF_PAT_ICONS[p.id] || ''}<b>${p.label}</b><em>${p.en}</em>
    </button>`).join('');
}

/* ----------------------------- model cards ------------------------------- */

function sfUpdateModelCards() {
  const st = SF_STATE;
  const items = PRESET_META.map(m => {
    const mod = st.models[m.id] || (st.models[m.id] = buildPresetModel(m.id));
    return { id: m.id, num: mod.num, name: mod.name, short: mod.short, dims: mod.dims };
  });
  if (st.customModel) {
    items.push({
      id: 'custom', num: st.customModel.num || '05', name: st.customModel.name,
      short: st.customModel.short, dims: st.customModel.dims,
    });
  }
  $('model-grid').innerHTML = items.map(it => `
    <button type="button" class="model-card${it.id === st.modelId ? ' active' : ''}" data-model="${it.id}" title="${it.name}">
      <div class="mc-top"><span class="mc-num">${it.num}</span><span class="mc-icon">${SF_ICONS[it.id] || ''}</span></div>
      <div class="mc-name">${it.name}</div>
      <div class="mc-tag">${it.short}</div>
      <div class="mc-meta">${it.dims[0]}×${it.dims[1]}×${it.dims[2]} mm</div>
    </button>`).join('');
}

function sfSelectModel(id) {
  const st = SF_STATE;
  if (id === 'custom' && !st.customModel) return;
  if (st.modelId === id && st.slice) return;
  st.modelId = id;
  sfUpdateModelCards();
  sfPerformSlice({ keepView: false });
  if (SF_VIEWPORT) SF_VIEWPORT.setCameraPreset('iso', false);
  sfSetActiveCam('iso');
  sfToast(`已切换模型 · ${st.model ? st.model.name : id}`);
}

/* ---------------------------- virtual G-Code ----------------------------- */

function sfCodeLineClass(raw) {
  const c = (raw || '').trimStart();
  if (!c || c[0] === ';') return 'comment';
  const two = c.slice(0, 2);
  if (two === 'G0') return 'cmd-g0';
  if (two === 'G1') return 'cmd-g1';
  if (c[0] === 'M') return 'cmd-m';
  if (c[0] === 'G') return 'cmd-g';
  return '';
}

function sfBuildCodeView(parsed) {
  SF_CODE.lines = parsed.lines;
  SF_CODE.total = parsed.lines.length;
  SF_CODE.start = -1;
  SF_CODE.end = -1;
  $('code-spacer').style.height = `${SF_CODE.total * SF_ROW_H}px`;
  const rows = $('code-rows');
  rows.innerHTML = '';
  rows.style.transform = 'translate3d(0, 0, 0)';
  $('code-view').scrollTop = 0;
  SF_STATE.currentLine = -1;
  sfRenderCodeWindow(true);
}

function sfRenderCodeWindow(force = false) {
  const cv = $('code-view');
  const rows = $('code-rows');
  const total = SF_CODE.total;
  if (!total) { rows.innerHTML = ''; return; }
  const h = cv.clientHeight || 260;
  const top = cv.scrollTop;
  const start = Math.max(0, Math.floor(top / SF_ROW_H) - 8);
  const end = Math.min(total, Math.ceil((top + h) / SF_ROW_H) + 8);
  if (!force && start === SF_CODE.start && end === SF_CODE.end) return;
  SF_CODE.start = start;
  SF_CODE.end = end;
  let html = '';
  for (let i = start; i < end; i++) {
    const raw = SF_CODE.lines[i] || '';
    const cls = sfCodeLineClass(raw);
    html += `<div class="code-row ${cls}${i === SF_STATE.currentLine ? ' current' : ''}" data-line="${i}"><span class="ln">${i + 1}</span><span class="tx">${sfEsc(raw)}</span></div>`;
  }
  rows.style.transform = `translate3d(0, ${start * SF_ROW_H}px, 0)`;
  rows.innerHTML = html;
}

function sfSetCurrentLine(lineNo, forceScroll = false) {
  const st = SF_STATE;
  if (lineNo == null || lineNo < 0) lineNo = 0;
  if (lineNo === st.currentLine && !forceScroll) return;
  st.currentLine = lineNo;
  if (st.follow) {
    const cv = $('code-view');
    const h = cv.clientHeight || 260;
    const y = lineNo * SF_ROW_H;
    const top = cv.scrollTop, bottom = top + h;
    if (forceScroll || y < top + SF_ROW_H * 2 || y > bottom - SF_ROW_H * 5) {
      cv.scrollTop = Math.max(0, y - h * 0.45);
    }
    sfRenderCodeWindow();
  }
  const rows = $('code-rows');
  const prev = rows.querySelector('.code-row.current');
  if (prev) prev.classList.remove('current');
  const next = rows.querySelector(`.code-row[data-line="${lineNo}"]`);
  if (next) next.classList.add('current');
}

function sfUpdateFollowButton() {
  const b = $('btn-follow');
  if (b) b.classList.toggle('active', !!SF_STATE.follow);
}

function sfToggleFollow() {
  const st = SF_STATE;
  st.follow = !st.follow;
  sfUpdateFollowButton();
  if (st.follow && st.parsed && st.parsed.moves.length) {
    const m = st.parsed.moves[st.view.moveIdx] || st.parsed.moves[0];
    sfSetCurrentLine(m.line | 0, true);
  }
  sfToast(st.follow ? '已开启 G-Code 当前行跟随' : '已关闭跟随，可自由滚动查看 G-Code');
}

/* -------------------------- view / playback core ------------------------- */

function sfResolveMove(layerIdx, progress) {
  const parsed = SF_STATE.parsed;
  const lp = parsed.layers[layerIdx];
  const n = lp.endMove - lp.startMove;
  if (n <= 0) return { rel: 0, localT: 0, moveIdx: lp.startMove, order: -1, n: 0 };
  if (progress <= 0) return { rel: 0, localT: 0, moveIdx: lp.startMove, order: -1, n };
  if (progress >= 1) return { rel: n - 1, localT: 1, moveIdx: lp.endMove - 1, order: n - 1 + 0.9999, n };
  const target = lp.t0 + progress * Math.max(1e-9, lp.t1 - lp.t0);
  let lo = lp.startMove, hi = lp.endMove - 1, ans = lp.endMove - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (parsed.moves[mid].t1 > target + 1e-9) { ans = mid; hi = mid - 1; } else lo = mid + 1;
  }
  const m = parsed.moves[ans];
  const dt = Math.max(1e-9, m.t1 - m.t0);
  const lt = sfClamp((target - m.t0) / dt, 0, 1);
  const rel = ans - lp.startMove;
  const order = lt > 1e-5 ? rel + lt - 1e-4 : rel - 1e-4;
  return { rel, localT: lt, moveIdx: ans, order, n };
}

function sfApplyView(layerIdx, progress) {
  const st = SF_STATE;
  const parsed = st.parsed;
  if (!parsed || !parsed.layers.length) return;
  layerIdx = Math.round(sfClamp(layerIdx, 0, st.layerCount - 1));
  progress = sfClamp(progress, 0, 1);
  const lp = parsed.layers[layerIdx];
  const info = sfResolveMove(layerIdx, progress);
  const moves = parsed.moves;
  const m = moves[Math.min(info.moveIdx, moves.length - 1)];
  if (!m) return;
  const dur = Math.max(0, lp.t1 - lp.t0);

  st.view.layer = layerIdx;
  st.view.progress = progress;
  st.view.moveIdx = info.moveIdx;
  st.view.localT = info.localT;
  st.view.order = info.order;
  st.view.time = progress <= 0 ? lp.t0 : (progress >= 1 ? lp.t1 : lp.t0 + progress * dur);

  let ext;
  if (progress <= 0) ext = parsed.prefixExtrude[lp.startMove] || 0;
  else if (progress >= 1) ext = parsed.prefixExtrude[info.moveIdx + 1] || 0;
  else {
    ext = parsed.prefixExtrude[info.moveIdx] || 0;
    if (m.type !== 'TRAVEL') ext += m.dxy * info.localT;
  }
  st.view.extruded = ext;

  // 3D scene state
  SF_VIEWPORT.setView(layerIdx, info.order);
  const t = info.localT;
  const gx = m.x0 + (m.x1 - m.x0) * t;
  const gy = m.y0 + (m.y1 - m.y0) * t;
  const gz = m.z0 + (m.z1 - m.z0) * t;
  const w = gcodeToWorld(gx, gy, gz);
  const movingExtrude = m.type !== 'TRAVEL' && progress > 0 && t > 0.0005 && t < 0.9995;
  SF_VIEWPORT.setHeadWorld(w[0], w[1], w[2], movingExtrude);

  // dock readouts
  const n = lp.endMove - lp.startMove;
  const done = progress <= 0 ? 0 : (progress >= 1 ? n : sfClamp(info.moveIdx - lp.startMove + 1, 0, n));
  $('ro-layer').textContent = `${sfPad(layerIdx + 1, 3)} / ${st.layerCount}`;
  $('ro-line').textContent = sfPad((m.line | 0) + 1, 5);
  $('ro-extruded').textContent = `${(ext / 1000).toFixed(3)} m`;
  $('ro-time').textContent = `${sfClock(st.view.time)} / ${sfClock(st.stats.timeSec)}`;
  $('ro-progress-pct').textContent = `${Math.round(progress * 100)}%`;
  $('ro-move').textContent = `走刀 ${done} / ${n}`;
  $('ro-z').textContent = `Z = ${lp.z.toFixed(2)} mm`;

  // sliders + chips
  const slL = $('sl-layer'), slP = $('sl-progress');
  slL.max = String(Math.max(1, st.layerCount));
  slL.value = String(layerIdx + 1);
  slL.style.setProperty('--fill', `${st.layerCount > 1 ? Math.round(layerIdx / (st.layerCount - 1) * 100) : 100}%`);
  $('layer-chip').textContent = `L ${sfPad(layerIdx + 1, 3)}`;
  $('ls-max').textContent = String(st.layerCount);
  const pct = Math.round(progress * 100);
  slP.value = String(pct);
  slP.style.setProperty('--fill', `${pct}%`);

  // G-Code highlight (+ follow scroll)
  sfSetCurrentLine(m.line | 0);
}

function sfApplyViewFromTime(t) {
  const st = SF_STATE;
  const parsed = st.parsed;
  if (!parsed || !parsed.layers.length) return;
  const total = st.stats.timeSec || 0;
  t = sfClamp(t, 0, total);
  let lo = 0, hi = parsed.layers.length - 1, ans = hi;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (parsed.layers[mid].t1 > t + 1e-9) { ans = mid; hi = mid - 1; } else lo = mid + 1;
  }
  const lp = parsed.layers[ans];
  const dur = Math.max(1e-9, lp.t1 - lp.t0);
  let p = (t - lp.t0) / dur;
  if (t >= total - 1e-6) p = 1;
  sfApplyView(ans, sfClamp(p, 0, 1));
  st.view.time = t;
}

function sfUpdatePlayButton() {
  const btn = $('btn-play');
  if (!btn) return;
  const playing = !!SF_STATE.view.playing;
  btn.classList.toggle('playing', playing);
  const icon = btn.querySelector('.play-icon');
  const label = btn.querySelector('.play-label');
  if (icon) icon.textContent = playing ? '⏸' : '▶';
  if (label) label.textContent = playing ? '暂停仿真' : '播放仿真';
}

function sfUpdateSpeedButtons() {
  document.querySelectorAll('.speed-btn').forEach(b => {
    b.classList.toggle('active', Number(b.dataset.speed) === SF_STATE.view.speed);
  });
}

function sfPause() {
  if (SF_STATE.view.playing) {
    SF_STATE.view.playing = false;
    sfUpdatePlayButton();
  }
}

function sfTogglePlay() {
  const st = SF_STATE;
  if (!st.parsed || !st.parsed.moves.length) return;
  if (st.view.playing) { sfPause(); return; }
  let t = st.view.time;
  if (t >= st.stats.timeSec - 1e-4) t = 0;
  if (!st.follow) { st.follow = true; sfUpdateFollowButton(); }
  st.view.playing = true;
  sfApplyViewFromTime(t);
  sfUpdatePlayButton();
}

function sfResetView() {
  const st = SF_STATE;
  if (!st.parsed) return;
  sfPause();
  st.follow = true;
  sfUpdateFollowButton();
  sfApplyViewFromTime(0);
  sfToast('已重置到第 1 层起点');
}

function sfJumpToLine(lineNo) {
  const st = SF_STATE;
  if (!st.parsed || !st.parsed.moves.length) return;
  sfPause();
  const mi = findMoveForLine(st.parsed, lineNo);
  const mv = st.parsed.moves[sfClamp(mi, 0, st.parsed.moves.length - 1)];
  if (!mv) return;
  const layerIdx = sfClamp(mv.layer | 0, 0, st.layerCount - 1);
  const lp = st.parsed.layers[layerIdx];
  const targetT = mv.t0 + (mv.t1 - mv.t0) * 0.65;
  const dur = Math.max(1e-9, lp.t1 - lp.t0);
  const p = sfClamp((targetT - lp.t0) / dur, 0, 1);
  sfApplyView(layerIdx, p);
}

function sfFrame(now) {
  const st = SF_STATE;
  if (!st.lastFrame) st.lastFrame = now;
  let dt = (now - st.lastFrame) / 1000;
  st.lastFrame = now;
  if (!Number.isFinite(dt) || dt < 0) dt = 0.016;
  dt = Math.min(0.1, dt);
  if (st.view.playing && st.parsed) {
    const total = st.stats.timeSec;
    let t = st.view.time + dt * st.view.speed;
    if (t >= total - 1e-9) {
      t = total;
      st.view.playing = false;
      sfUpdatePlayButton();
    }
    sfApplyViewFromTime(t);
  }
  if (SF_VIEWPORT) SF_VIEWPORT.update(dt);
  st.renderFrames++;
  if (!st.ready && SF_VIEWPORT) {
    st.ready = true;
    document.documentElement.dataset.ready = '1';
  }
  requestAnimationFrame(sfFrame);
}

/* ------------------------------ slicing flow ----------------------------- */

function sfScheduleSlice(keepView) {
  const st = SF_STATE;
  clearTimeout(st.sliceTimer);
  document.documentElement.dataset.slicing = '1';
  st.sliceTimer = setTimeout(() => {
    st.sliceTimer = null;
    sfPerformSlice({ keepView });
  }, 110);
}

function sfPerformSlice(opts = {}) {
  const st = SF_STATE;
  clearTimeout(st.sliceTimer);
  st.sliceTimer = null;
  document.documentElement.dataset.slicing = '1';
  st.params = normalizeParams(st.params);
  let model;
  if (st.modelId === 'custom' && st.customModel) model = st.customModel;
  else {
    if (!st.models[st.modelId]) st.models[st.modelId] = buildPresetModel(st.modelId);
    model = st.models[st.modelId];
  }
  st.model = model;

  const t0 = performance.now();
  const res = sliceModel(model, st.params);
  const wallMs = performance.now() - t0;
  st.slice = res;
  st.lastSliceMs = res.sliceMs || wallMs;
  st.editedText = null;
  st.parsedEdited = false;
  st.sliceSeq++;

  sfInstallParsed(res.parsed, res.stats, {
    keepView: !!opts.keepView,
    follow: opts.keepView ? st.follow : false,
    sliceMs: st.lastSliceMs,
  });

  document.documentElement.dataset.slicing = '0';
  document.documentElement.dataset.sliceSeq = String(st.sliceSeq);
  document.documentElement.dataset.layers = String(st.layerCount);
  document.documentElement.dataset.model = st.modelId;
}

function sfInstallParsed(parsed, stats, opts = {}) {
  const st = SF_STATE;
  const prevCount = st.layerCount || 0;
  const prevLayer = st.view.layer || 0;
  const prevProgress = st.view.progress;
  st.parsed = parsed;
  st.stats = stats;
  st.layerCount = parsed.layers.length;
  st.view.playing = false;
  sfUpdatePlayButton();

  SF_VIEWPORT.setModelHeight(st.model.height);
  SF_VIEWPORT.setData(parsed, st.params.layerHeight);

  sfBuildCodeView(parsed);
  st.follow = !!opts.follow;
  sfUpdateFollowButton();
  sfUpdateStaticUI(opts);

  let layerIdx, progress;
  if (opts.keepView && prevCount > 0 && st.layerCount > 0) {
    layerIdx = Math.round(prevLayer / Math.max(1, prevCount - 1) * Math.max(0, st.layerCount - 1));
    progress = prevProgress;
  } else {
    layerIdx = Math.max(0, st.layerCount - 1);
    progress = 1;
  }
  sfApplyView(layerIdx, progress);
}

function sfUpdateStaticUI(opts = {}) {
  const st = SF_STATE;
  const stats = st.stats;
  const model = st.model;
  if (!stats || !model) return;

  $('stat-time').textContent = sfDurShort(stats.timeSec);
  $('stat-length').textContent = `${(stats.filamentMM / 1000).toFixed(2)} m`;
  $('stat-weight').textContent = `${stats.weightG.toFixed(1)} g`;
  $('stat-layers').textContent = String(st.layerCount);
  $('stat-slice').textContent = opts.sliceMs != null
    ? `${Math.round(opts.sliceMs)} ms`
    : (st.lastSliceMs != null ? `${Math.round(st.lastSliceMs)} ms` : '--');

  const tl = stats.typeLen || {};
  $('len-outer').textContent = sfLen(tl['WALL-OUTER'] || 0);
  $('len-inner').textContent = sfLen(tl['WALL-INNER'] || 0);
  $('len-infill').textContent = sfLen(tl.INFILL || 0);
  $('len-travel').textContent = sfLen(tl.TRAVEL || 0);

  $('code-stats').textContent = `${sfNum(SF_CODE.total)} 行 · ${((stats.byteLength || 0) / 1048576).toFixed(2)} MB`;
  const cm = $('code-mode');
  cm.textContent = st.parsedEdited ? '● MANUAL · 已编辑' : '● AUTO · 自动切片';
  cm.classList.toggle('manual', !!st.parsedEdited);

  const dims = model.dims;
  const patLabel = st.params.infillPattern === 'grid' ? 'Grid 直线网格'
    : st.params.infillPattern === 'honeycomb' ? 'Honeycomb 六角蜂窝' : 'Triangles 三角格';
  const tags = [];
  if (model.id === 'vase') tags.push('<span class="hot">薄壳模式 · 无内部填充</span>');
  else tags.push(`<span class="hot">${patLabel} 填充</span>`);
  tags.push(`<span>${st.params.wallCount} 圈壁</span>`);
  tags.push(`<span>${Math.round(st.params.infillDensity * 100)}% 密度</span>`);
  tags.push(`<span>${st.params.nozzleTemp} °C</span>`);
  $('hud-model').innerHTML = `
    <div class="hm-kicker">MODEL ${model.num} · ${model.short}</div>
    <div class="hm-name">${model.name}</div>
    <div class="hm-sub">${dims[0]} × ${dims[1]} × ${dims[2]} mm · ${st.layerCount} 层 · 层高 ${st.params.layerHeight.toFixed(2)} mm</div>
    <div class="hm-tags">${tags.join('')}</div>`;

  let note;
  if (model.id === 'vase') note = '薄壳模式：仅内外壁，无内部填充';
  else if (model.id === 'custom') note = `手绘截面 · 壁厚 ${Number(model.custom.wallThickness).toFixed(1)} mm`;
  else note = model.tag;
  $('model-note').innerHTML = `<span>${note}</span><b>${dims[0]}×${dims[1]}×${dims[2]} mm</b>`;

  $('ls-max').textContent = String(st.layerCount);
  $('sl-layer').max = String(Math.max(1, st.layerCount));
  $('toggle-travel').classList.toggle('active', !!st.showTravel);
  sfUpdateParamUI();
}

/* ------------------------------ edit modal ------------------------------- */

function sfUpdateEditInfo() {
  const ta = $('edit-textarea');
  if (!ta || !SF_STATE.slice) return;
  const text = ta.value;
  const lines = text ? text.split('\n').length : 0;
  const mb = (new Blob([text]).size / 1048576).toFixed(2);
  const modified = text !== SF_STATE.slice.gcode;
  $('edit-info').innerHTML = `当前文本 <b>${sfNum(lines)}</b> 行 · <b>${mb} MB</b> · 引擎自动切片 <b>${sfNum(SF_STATE.slice.stats.lineCount)}</b> 行` + (modified ? ' · <b>已修改，待应用</b>' : ' · 未修改');
}

function sfShowEditErrors(errors, kind) {
  const box = $('edit-errors');
  box.className = 'edit-errors' + (kind ? ' ' + kind : '');
  if (kind === 'ready') {
    box.textContent = '可直接修改坐标 X/Y/Z、挤出量 E、进给 F、速度或注释；点击“应用修改并仿真”时执行完整 G-Code 合法性校验并重建刀路。';
  } else if (kind === 'ok') {
    box.textContent = '✓ G-Code 校验通过，点击“应用修改并仿真”重建走刀仿真。';
  } else {
    box.textContent = `✗ 发现 ${errors.length} 处问题：\n`
      + errors.slice(0, 8).map(e => '  ' + e).join('\n')
      + (errors.length > 8 ? `\n  … 其余 ${errors.length - 8} 处` : '');
  }
}

function sfOpenEditModal() {
  const st = SF_STATE;
  if (!st.slice) return;
  const ta = $('edit-textarea');
  ta.value = st.editedText != null ? st.editedText : st.slice.gcode;
  sfUpdateEditInfo();
  sfShowEditErrors([], 'ready');
  sfOpenModal('modal-edit');
  ta.scrollTop = 0;
  setTimeout(() => {
    try { ta.focus(); ta.setSelectionRange(0, 0); } catch (e) { /* ignore */ }
  }, 40);
}

function sfApplyEdited() {
  const st = SF_STATE;
  if (!st.slice) return;
  const text = $('edit-textarea').value;
  if (text === st.slice.gcode) {
    st.editedText = null;
    st.parsedEdited = false;
    sfInstallParsed(st.slice.parsed, st.slice.stats, { keepView: false, follow: false, sliceMs: st.lastSliceMs });
    sfCloseModal('modal-edit');
    sfToast('已恢复为自动生成的 G-Code');
    return;
  }
  const v = validateGcodeText(text);
  if (!v.ok) {
    sfShowEditErrors(v.errors, 'err');
    return;
  }
  let parsed;
  try {
    parsed = parseGcode(text);
  } catch (err) {
    sfShowEditErrors(['解析失败：' + (err && err.message ? err.message : err)], 'err');
    return;
  }
  if (!parsed.moves.length || !parsed.layers.length) {
    sfShowEditErrors(['未解析到有效的 G0/G1 运动或层信息'], 'err');
    return;
  }
  st.editedText = text;
  st.parsedEdited = true;
  sfInstallParsed(parsed, parsed.stats, { keepView: false, follow: false, sliceMs: st.lastSliceMs });
  st.sliceSeq++;
  document.documentElement.dataset.sliceSeq = String(st.sliceSeq);
  document.documentElement.dataset.layers = String(st.layerCount);
  sfCloseModal('modal-edit');
  sfToast(`G-Code 修改已应用 · ${sfNum(parsed.layers.length)} 层 / ${sfNum(parsed.moves.length)} 步`);
}

/* ------------------------------- download -------------------------------- */

function sfDownload() {
  const st = SF_STATE;
  if (!st.slice) return;
  const text = st.editedText != null ? st.editedText : st.slice.gcode;
  const fname = `SliceFlow3D_${st.modelId}_${st.params.layerHeight.toFixed(2)}mm_${Math.round(st.params.infillDensity * 100)}pct_${st.params.infillPattern}.gcode`;
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fname;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2000);
  st.lastDownload = { filename: fname, bytes: blob.size, at: Date.now() };
  sfToast(`已导出 ${fname} · ${(blob.size / 1024).toFixed(0)} KB`);
}

/* ----------------------------- modals common ----------------------------- */

function sfOpenModal(id) {
  const el = $(id);
  if (el) el.classList.remove('hidden');
}
function sfCloseModal(id) {
  const el = $(id);
  if (el) el.classList.add('hidden');
  if (id === 'modal-edit') {
    const ta = $('edit-textarea');
    if (ta) ta.blur();
  }
}

/* ------------------------------ draw board ------------------------------- */

function sfSetupDrawCanvas() {
  const c = $('draw-canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  SF_DRAW.dpr = dpr;
  c.width = Math.round(SF_DRAW.W * dpr);
  c.height = Math.round(SF_DRAW.W * dpr);
  SF_DRAW.canvas = c;
  SF_DRAW.ctx = c.getContext('2d');
  SF_DRAW.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function sfDrawGridPx(gx, gy) {
  return [SF_DRAW.PAD + gx * SF_DRAW.CELL, SF_DRAW.PAD + gy * SF_DRAW.CELL];
}

function sfDrawPointsMM() {
  return SF_DRAW.points.map(p => [(p.gx - 9) * 5, (9 - p.gy) * 5]);
}

function sfDrawEventToGrid(e) {
  const d = SF_DRAW;
  const rect = d.canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) / Math.max(1, rect.width) * d.W;
  const y = (e.clientY - rect.top) / Math.max(1, rect.height) * d.W;
  const gx = Math.round((x - d.PAD) / d.CELL);
  const gy = Math.round((y - d.PAD) / d.CELL);
  return { gx: sfClamp(gx, 0, d.N), gy: sfClamp(gy, 0, d.N) };
}

function sfDrawRedraw() {
  const d = SF_DRAW;
  const ctx = d.ctx;
  if (!ctx) return;
  const W = d.W, PAD = d.PAD, N = d.N, C = d.CELL, SPAN = N * C;

  ctx.clearRect(0, 0, W, W);
  const bg = ctx.createRadialGradient(W * 0.5, W * 0.42, 40, W * 0.5, W * 0.5, W * 0.74);
  bg.addColorStop(0, '#162231');
  bg.addColorStop(0.6, '#0c121b');
  bg.addColorStop(1, '#070a10');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, W);

  // grid paper
  ctx.fillStyle = 'rgba(255,255,255,0.016)';
  ctx.fillRect(PAD, PAD, SPAN, SPAN);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(120,168,230,0.13)';
  ctx.beginPath();
  for (let i = 0; i <= N; i++) {
    const p = PAD + i * C + 0.5;
    ctx.moveTo(p, PAD); ctx.lineTo(p, PAD + SPAN);
    ctx.moveTo(PAD, p); ctx.lineTo(PAD + SPAN, p);
  }
  ctx.stroke();
  // 10mm accent lines
  ctx.strokeStyle = 'rgba(120,184,255,0.17)';
  ctx.beginPath();
  for (let i = 0; i <= N; i += 2) {
    const p = PAD + i * C + 0.5;
    ctx.moveTo(p, PAD); ctx.lineTo(p, PAD + SPAN);
    ctx.moveTo(PAD, p); ctx.lineTo(PAD + SPAN, p);
  }
  ctx.stroke();
  // center axes
  ctx.setLineDash([4, 5]);
  ctx.strokeStyle = 'rgba(56,214,255,0.26)';
  ctx.beginPath();
  const mid = PAD + 9 * C + 0.5;
  ctx.moveTo(mid, PAD); ctx.lineTo(mid, PAD + SPAN);
  ctx.moveTo(PAD, mid); ctx.lineTo(PAD + SPAN, mid);
  ctx.stroke();
  ctx.setLineDash([]);
  // grid border
  ctx.strokeStyle = 'rgba(255,255,255,0.17)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(PAD + 0.5, PAD + 0.5, SPAN, SPAN);

  // edge labels every 15mm
  ctx.font = '600 9px "JetBrains Mono", Consolas, monospace';
  ctx.fillStyle = 'rgba(140,175,210,0.55)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= N; i += 3) {
    const p = PAD + i * C;
    const mm = (i - 9) * 5;
    ctx.fillText(String(mm), p, 14);
    ctx.fillText(String(-mm), 13, p);
  }
  ctx.fillStyle = 'rgba(255,140,60,0.78)';
  ctx.textAlign = 'right';
  ctx.fillText('X →', PAD + SPAN, 14);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(140,175,210,0.25)';
  ctx.font = '700 10.5px "JetBrains Mono", Consolas, monospace';
  ctx.fillText('SNAP 5 mm GRID · 90 × 90 mm', W / 2, W - 12);

  const pts = d.points;
  const px = pts.map(p => sfDrawGridPx(p.gx, p.gy));
  ctx.save();
  if (px.length) {
    if (d.closed) {
      ctx.beginPath();
      px.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,122,26,0.18)';
      ctx.fill();
      ctx.shadowColor = 'rgba(255,122,26,0.7)';
      ctx.shadowBlur = 15;
      ctx.strokeStyle = '#ff8a3a';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else {
      ctx.beginPath();
      px.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.shadowColor = 'rgba(255,122,26,0.6)';
      ctx.shadowBlur = 10;
      ctx.strokeStyle = 'rgba(255,142,64,0.95)';
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.shadowBlur = 0;
      if (d.hover) {
        const hov = sfDrawGridPx(d.hover.gx, d.hover.gy);
        const last = px[px.length - 1];
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = 'rgba(56,214,255,0.82)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(last[0], last[1]);
        ctx.lineTo(hov[0], hov[1]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(hov[0], hov[1], 3.6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56,214,255,0.88)';
        ctx.fill();
      }
    }
    px.forEach(([x, y], i) => {
      ctx.beginPath();
      ctx.arc(x, y, i === 0 ? 5.8 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? '#091119' : '#0c131c';
      ctx.fill();
      ctx.lineWidth = i === 0 ? 2.4 : 1.8;
      ctx.strokeStyle = i === 0 ? '#38d6ff' : '#ffb066';
      ctx.stroke();
      if (i === 0 && pts.length >= 3 && !d.closed) {
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(56,214,255,0.5)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });
  }
  ctx.restore();
}

function sfDrawUpdateStatus() {
  const d = SF_DRAW;
  const pts = d.points;
  const status = $('draw-status');
  const gen = $('draw-generate');
  let cls = '', txt = '', canGen = false;

  if (!pts.length) {
    txt = '尚未绘制轮廓 · 在左侧方格中点击格点开始绘制';
  } else if (pts.length < 3) {
    txt = `已落点 ${pts.length} 个顶点 · 至少需要 3 个顶点`;
  } else if (!d.closed) {
    txt = `已落点 ${pts.length} 个顶点 · 再次点击起点或双击画板闭合多边形`;
  } else {
    const mm = sfDrawPointsMM();
    const v = validateCustomPolygon(mm);
    if (v.ok) {
      cls = 'ok';
      canGen = true;
      txt = `✓ 多边形闭合有效 · 面积 ${v.area.toFixed(1)} mm² · 周长 ${v.perimeter.toFixed(1)} mm · ${v.pts.length} 顶点\n将拉伸 ${$('draw-height').value} mm · 壁厚 ${Number($('draw-wall').value).toFixed(1)} mm`;
    } else {
      cls = 'err';
      txt = `✗ 轮廓无效：${v.error} · 可右键或撤销修改顶点`;
    }
  }
  status.className = 'draw-status' + (cls ? ' ' + cls : '');
  status.textContent = txt;
  gen.disabled = !canGen;
}

function sfSyncDrawSliders() {
  const hs = $('draw-height'), ws = $('draw-wall');
  $('draw-height-val').textContent = `${hs.value} mm`;
  hs.style.setProperty('--fill', `${(Number(hs.value) - 5) / (100 - 5) * 100}%`);
  $('draw-wall-val').textContent = `${Number(ws.value).toFixed(1)} mm`;
  ws.style.setProperty('--fill', `${Number(ws.value) / 10 * 100}%`);
}

function sfDrawUndo() {
  const d = SF_DRAW;
  if (!d.points.length) return;
  if (d.closed) d.closed = false;
  d.points.pop();
  d.hover = null;
  sfDrawRedraw();
  sfDrawUpdateStatus();
}

function sfDrawClear() {
  SF_DRAW.points = [];
  SF_DRAW.hover = null;
  SF_DRAW.closed = false;
  sfDrawRedraw();
  sfDrawUpdateStatus();
}

function sfDrawClosePolygon() {
  const d = SF_DRAW;
  if (d.closed || d.points.length < 3) return;
  d.closed = true;
  d.hover = null;
  sfDrawRedraw();
  sfDrawUpdateStatus();
}

function sfOpenDrawModal() {
  SF_DRAW.points = [];
  SF_DRAW.hover = null;
  SF_DRAW.closed = false;
  $('draw-height').value = '30';
  $('draw-wall').value = '2';
  sfSyncDrawSliders();
  $('draw-coords').textContent = 'x: --   y: --';
  sfDrawRedraw();
  sfDrawUpdateStatus();
  sfOpenModal('modal-draw');
}

function sfGenerateCustomModel() {
  const gen = $('draw-generate');
  if (gen.disabled) return;
  const st = SF_STATE;
  const mm = sfDrawPointsMM();
  const height = parseFloat($('draw-height').value);
  const wall = parseFloat($('draw-wall').value);
  let model;
  try {
    model = buildCustomModel({ points: mm, height, wallThickness: wall });
  } catch (err) {
    sfToast('生成手绘模型失败：' + (err && err.message ? err.message : err));
    return;
  }
  st.customModel = model;
  st.modelId = 'custom';
  sfUpdateModelCards();
  sfCloseModal('modal-draw');
  sfPerformSlice({ keepView: false });
  if (SF_VIEWPORT) SF_VIEWPORT.setCameraPreset('iso', false);
  sfSetActiveCam('iso');
  sfToast(`手绘模型已生成并切片 · ${model.dims[0]} × ${model.dims[1]} × ${model.dims[2]} mm`);
}

/* ------------------------------ camera UI -------------------------------- */

function sfSetActiveCam(cam) {
  document.querySelectorAll('.cam-btn').forEach(b => b.classList.toggle('active', b.dataset.cam === cam));
}

/* ------------------------------ event wiring ----------------------------- */

function sfBindEvents() {
  // parameter sliders
  $('param-list').addEventListener('input', (e) => {
    const input = e.target.closest('input[data-param]');
    if (!input) return;
    const st = SF_STATE;
    const key = input.dataset.param;
    const def = PARAM_DEFS.find(d => d.key === key);
    if (!def) return;
    let v = parseFloat(input.value);
    if (!Number.isFinite(v)) v = def.default;
    v = Math.round(v / def.step) * def.step;
    v = sfClamp(v, def.min, def.max);
    st.params[key] = +v.toFixed(4);
    sfUpdateParamUI();
    sfScheduleSlice(true);
  });

  // infill pattern buttons
  $('pattern-select').addEventListener('click', (e) => {
    const btn = e.target.closest('.pat-btn');
    if (!btn) return;
    const st = SF_STATE;
    if (st.params.infillPattern === btn.dataset.pattern) return;
    st.params.infillPattern = btn.dataset.pattern;
    sfUpdateParamUI();
    sfScheduleSlice(true);
  });

  // model cards
  $('model-grid').addEventListener('click', (e) => {
    const card = e.target.closest('.model-card');
    if (!card) return;
    sfSelectModel(card.dataset.model);
  });

  // topbar
  $('btn-draw').addEventListener('click', sfOpenDrawModal);
  $('btn-download').addEventListener('click', sfDownload);

  // transport
  $('btn-play').addEventListener('click', sfTogglePlay);
  $('btn-reset').addEventListener('click', sfResetView);
  $('speed-group').addEventListener('click', (e) => {
    const btn = e.target.closest('.speed-btn');
    if (!btn) return;
    const s = Number(btn.dataset.speed);
    if (![1, 5, 20].includes(s)) return;
    SF_STATE.view.speed = s;
    sfUpdateSpeedButtons();
  });

  // layer slider (vertical cut-away)
  $('sl-layer').addEventListener('input', (e) => {
    sfPause();
    const idx = parseInt(e.target.value, 10) - 1;
    sfApplyView(idx, 1);
  });

  // in-layer progress slider
  $('sl-progress').addEventListener('input', (e) => {
    sfPause();
    const p = parseInt(e.target.value, 10) / 100;
    sfApplyView(SF_STATE.view.layer, p);
  });

  // travel toggle
  $('toggle-travel').addEventListener('click', () => {
    const st = SF_STATE;
    st.showTravel = !st.showTravel;
    if (SF_VIEWPORT) SF_VIEWPORT.setTravelVisible(st.showTravel);
    $('toggle-travel').classList.toggle('active', st.showTravel);
    sfToast(st.showTravel ? '快速空移路径：显示' : '快速空移路径：隐藏');
  });

  // camera presets
  $('hud-camera').addEventListener('click', (e) => {
    const btn = e.target.closest('.cam-btn');
    if (!btn || !SF_VIEWPORT) return;
    const cam = btn.dataset.cam;
    SF_VIEWPORT.setCameraPreset(cam, false);
    sfSetActiveCam(cam);
  });

  // G-Code viewer
  const cv = $('code-view');
  cv.addEventListener('scroll', () => sfRenderCodeWindow());
  cv.addEventListener('click', (e) => {
    const row = e.target.closest('.code-row');
    if (!row) return;
    sfJumpToLine(parseInt(row.dataset.line, 10));
  });
  cv.addEventListener('wheel', () => {
    if (SF_STATE.follow) {
      SF_STATE.follow = false;
      sfUpdateFollowButton();
    }
  }, { passive: true });
  $('btn-follow').addEventListener('click', sfToggleFollow);
  $('btn-edit').addEventListener('click', sfOpenEditModal);

  // modal close buttons / backdrop
  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => sfCloseModal(btn.dataset.close));
  });
  document.querySelectorAll('.modal-backdrop').forEach(bd => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd) sfCloseModal(bd.id);
    });
  });

  // edit modal
  $('edit-textarea').addEventListener('input', () => {
    sfShowEditErrors([], 'ready');
    clearTimeout(SF_EDIT_INFO_TIMER);
    SF_EDIT_INFO_TIMER = setTimeout(sfUpdateEditInfo, 180);
  });
  $('edit-restore').addEventListener('click', () => {
    if (!SF_STATE.slice) return;
    $('edit-textarea').value = SF_STATE.slice.gcode;
    sfUpdateEditInfo();
    sfShowEditErrors([], 'ok');
  });
  $('edit-apply').addEventListener('click', sfApplyEdited);

  // draw board
  const cvs = $('draw-canvas');
  cvs.addEventListener('mousemove', (e) => {
    const d = SF_DRAW;
    const g = sfDrawEventToGrid(e);
    d.hover = { gx: g.gx, gy: g.gy };
    $('draw-coords').textContent = `x: ${(g.gx - 9) * 5} mm   y: ${(9 - g.gy) * 5} mm`;
    if (!d.closed) sfDrawRedraw();
  });
  cvs.addEventListener('mouseleave', () => {
    SF_DRAW.hover = null;
    $('draw-coords').textContent = 'x: --   y: --';
    if (!SF_DRAW.closed) sfDrawRedraw();
  });
  cvs.addEventListener('click', (e) => {
    const d = SF_DRAW;
    if (d.closed) return;
    const g = sfDrawEventToGrid(e);
    if (d.points.length >= 3) {
      const first = d.points[0];
      const a = sfDrawGridPx(first.gx, first.gy), b = sfDrawGridPx(g.gx, g.gy);
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= 22) {
        sfDrawClosePolygon();
        return;
      }
    }
    const last = d.points[d.points.length - 1];
    if (last && last.gx === g.gx && last.gy === g.gy) return;
    d.points.push(g);
    d.hover = { gx: g.gx, gy: g.gy };
    sfDrawRedraw();
    sfDrawUpdateStatus();
  });
  cvs.addEventListener('dblclick', (e) => {
    e.preventDefault();
    sfDrawClosePolygon();
  });
  cvs.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    sfDrawUndo();
  });
  $('draw-undo').addEventListener('click', sfDrawUndo);
  $('draw-clear').addEventListener('click', sfDrawClear);
  $('draw-generate').addEventListener('click', sfGenerateCustomModel);
  $('draw-height').addEventListener('input', () => {
    sfSyncDrawSliders();
    sfDrawUpdateStatus();
  });
  $('draw-wall').addEventListener('input', () => {
    sfSyncDrawSliders();
    sfDrawUpdateStatus();
  });

  // keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    const openModals = Array.from(document.querySelectorAll('.modal-backdrop:not(.hidden)'));
    if (openModals.length) {
      if (e.key === 'Escape') {
        e.preventDefault();
        sfCloseModal(openModals[openModals.length - 1].id);
        return;
      }
      if (openModals[openModals.length - 1].id === 'modal-draw' && e.key === 'Backspace') {
        const tag = (e.target.tagName || '').toLowerCase();
        if (tag !== 'input' && tag !== 'textarea') {
          e.preventDefault();
          sfDrawUndo();
        }
      }
      return;
    }
    const tag = (e.target && e.target.tagName ? e.target.tagName : '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button' || tag === 'a' || e.target.isContentEditable) return;
    if (e.code === 'Space') {
      e.preventDefault();
      sfTogglePlay();
    }
  });
}

/* --------------------------------- init ---------------------------------- */

function sfInit() {
  const st = SF_STATE;
  PRESET_META.forEach(m => { st.models[m.id] = buildPresetModel(m.id); });
  sfBuildParamControls();
  sfUpdateModelCards();
  sfSetupDrawCanvas();

  SF_VIEWPORT = new Viewport($('gl'), $('stage'));
  sfBindEvents();

  sfPerformSlice({ keepView: false });
  SF_VIEWPORT.setCameraPreset('iso', true);
  sfSetActiveCam('iso');
  SF_VIEWPORT.setTravelVisible(st.showTravel);

  sfUpdateSpeedButtons();
  sfUpdatePlayButton();
  sfUpdateFollowButton();
  sfSyncDrawSliders();
  sfDrawUpdateStatus();
  sfDrawRedraw();

  requestAnimationFrame(sfFrame);
}

/* ------------------------------- debug API ------------------------------- */

window.__SF__ = {
  get state() { return SF_STATE; },
  get viewport() { return SF_VIEWPORT; },
  getParsed: () => SF_STATE.parsed,
  getStats: () => SF_STATE.stats,
  getView: () => ({ ...SF_STATE.view }),
  sliceNow: (opts) => sfPerformSlice(opts || {}),
  applyView: (layerIdx, progress) => { sfPause(); sfApplyView(layerIdx, progress); },
  seekTime: (t) => { sfPause(); sfApplyViewFromTime(t); },
  jumpToLine: (line) => sfJumpToLine(line),
  setFollow: (v) => { SF_STATE.follow = !!v; sfUpdateFollowButton(); },
  setSpeed: (s) => { SF_STATE.view.speed = s; sfUpdateSpeedButtons(); },
  togglePlay: sfTogglePlay,
  download: sfDownload,
  openModal: sfOpenModal,
  closeModal: sfCloseModal,
  getCodeText: () => (SF_STATE.editedText != null ? SF_STATE.editedText : (SF_STATE.slice ? SF_STATE.slice.gcode : '')),
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', sfInit);
} else {
  sfInit();
}