/* =====================================================================
 * UI layer: icon set, entity library, outliner, property inspector,
 * CSG panel, toolbar sync, toasts, status bar, shortcuts & events.
 * ===================================================================== */

const TYPE_ICONS = {
  box: '<path d="M12 3 20.5 7.5v9L12 21 3.5 16.5v-9z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/>',
  cylinder: '<ellipse cx="12" cy="5.6" rx="7" ry="2.9"/><path d="M5 5.6v12.8c0 1.6 3.13 2.9 7 2.9s7-1.3 7-2.9V5.6"/>',
  sphere: '<circle cx="12" cy="12" r="8.6"/><ellipse cx="12" cy="12" rx="8.6" ry="3.5"/><path d="M12 3.4c-2.4 2.2-3.6 5.1-3.6 8.6s1.2 6.4 3.6 8.6c2.4-2.2 3.6-5.1 3.6-8.6S14.4 5.6 12 3.4z"/>',
  cone: '<path d="M12 3.2 19 18.4M12 3.2 5 18.4"/><ellipse cx="12" cy="18.4" rx="7" ry="2.8"/>',
  torus: '<ellipse cx="12" cy="12" rx="9.4" ry="5.8"/><ellipse cx="12" cy="11.6" rx="4" ry="2.1"/>',
  wedge: '<path d="M3.5 19.5h13V8z"/><path d="M3.5 19.5l4-3.5h13l-4 3.5M16.5 8l-3.5 3v8.5"/>',
  csg: '<rect x="3.5" y="3.5" width="11.5" height="11.5" rx="1.6"/><rect x="9" y="9" width="11.5" height="11.5" rx="1.6"/>',
};

const ACTION_ICONS = {
  eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.6"/>',
  eyeOff: '<path d="M4 4l16 16"/><path d="M9.9 5.8A9.9 9.9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17.6 17.6 0 0 1-2.7 3.5M6.2 7.1A17 17 0 0 0 2.5 12s3.5 6.5 9.5 6.5c1.5 0 2.8-.4 4-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V7.6a4 4 0 0 1 7.6-1.7"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  trash: '<path d="M4.5 6.5h15M9.5 6.5V4.8h5v1.7M6.5 6.5l.9 12.2a1.5 1.5 0 0 0 1.5 1.3h6.2a1.5 1.5 0 0 0 1.5-1.3l.9-12.2M10 10.5v6M14 10.5v6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
};

const CSG_OP_ICONS = {
  union: '<svg viewBox="0 0 28 20" width="26" height="20" aria-hidden="true"><circle cx="10" cy="10" r="6.6" fill="currentColor"/><circle cx="18" cy="10" r="6.6" fill="currentColor" fill-opacity="0.72"/></svg>',
  subtract: '<svg viewBox="0 0 28 20" width="26" height="20" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M3.4 10a6.6 6.6 0 1 0 13.2 0 6.6 6.6 0 1 0-13.2 0Z M11.4 10a6.6 6.6 0 1 0 13.2 0 6.6 6.6 0 1 0-13.2 0Z"/><circle cx="18" cy="10" r="6.6" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2.4 2"/></svg>',
  intersect: '<svg viewBox="0 0 28 20" width="26" height="20" aria-hidden="true"><defs><clipPath id="csg-clip-a"><circle cx="10" cy="10" r="6.6"/></clipPath></defs><circle cx="10" cy="10" r="6.6" fill="none" stroke="currentColor" stroke-width="1.15" stroke-dasharray="2.4 2"/><circle cx="18" cy="10" r="6.6" fill="none" stroke="currentColor" stroke-width="1.15" stroke-dasharray="2.4 2"/><circle cx="18" cy="10" r="6.6" fill="currentColor" clip-path="url(#csg-clip-a)"/></svg>',
};

const UI = {
  inspectorRefs: null,
  modalOpen: false,
};

function $(id) { return document.getElementById(id); }

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function typeIconSvg(type) {
  const body = TYPE_ICONS[type] || TYPE_ICONS.csg;
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
function actionIconSvg(name) {
  const body = ACTION_ICONS[name] || '';
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

/* ---------------------------------------------------------------------
 * Toasts & status bar
 * --------------------------------------------------------------------- */
function toast(message, type = 'info', duration = 3000) {
  const host = $('toast-host');
  if (!host) return;
  const icons = { info: 'i', success: '✓', warn: '!', error: '✕' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.setAttribute('role', 'status');
  const ico = document.createElement('span');
  ico.className = 'toast-ico';
  ico.textContent = icons[type] || 'i';
  const msg = document.createElement('span');
  msg.className = 'toast-msg';
  msg.textContent = message;
  el.append(ico, msg);
  host.appendChild(el);
  while (host.children.length > 3) host.removeChild(host.firstChild);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 300);
  }, duration);
}

function setStatus(msg, busy = false) {
  const el = $('status-msg');
  if (el) el.textContent = msg;
  const dot = $('status-dot');
  if (dot) dot.classList.toggle('busy', !!busy);
}

function updateStatus() {
  const sel = state.selection.map(getObject).filter(Boolean);
  const el = $('status-selection');
  if (el) {
    if (!sel.length) el.textContent = '未选中实体';
    else if (sel.length === 1) el.textContent = `已选中：${sel[0].name}`;
    else el.textContent = `A：${sel[0].name}  |  B：${sel[1].name}`;
  }
  const hints = $('status-hints');
  if (hints) {
    hints.textContent = `视角 ${VIEW_DEFS[state.view].label} · 手柄 ${GIZMO_LABELS[state.gizmoMode]} · 吸附 ${state.snap.enabled ? `${state.snap.step} mm / ${state.snap.angle}°` : '关'} · 左键旋转 / 右键平移 / 滚轮缩放`;
  }
}

function updateUndoRedoUI() {
  const u = $('btn-undo');
  const r = $('btn-redo');
  if (u) u.disabled = state.undoStack.length === 0;
  if (r) r.disabled = state.redoStack.length === 0;
  const uc = $('undo-count');
  const rc = $('redo-count');
  if (uc) uc.textContent = state.undoStack.length ? String(state.undoStack.length) : '';
  if (rc) rc.textContent = state.redoStack.length ? String(state.redoStack.length) : '';
}

function updateStatsUI() {
  const stats = computeStats();
  const triEl = $('stats-triangles');
  if (triEl) triEl.textContent = formatInt(stats.triangles);
  const bboxEl = $('stats-bbox');
  if (bboxEl) {
    bboxEl.textContent = stats.bbox
      ? `${stats.bbox.w.toFixed(1)} × ${stats.bbox.d.toFixed(1)} × ${stats.bbox.h.toFixed(1)} mm`
      : '—';
  }
  if (UI.inspectorRefs) updateInspectorGeometryStats();
}

/* ---------------------------------------------------------------------
 * Toolbar state sync
 * --------------------------------------------------------------------- */
function syncViewUI() {
  for (const k of ['persp', 'top', 'front', 'right']) {
    const b = $('view-' + k);
    if (b) b.classList.toggle('active', state.view === k);
  }
  const lbl = $('hud-active-view');
  if (lbl) lbl.textContent = VIEW_DEFS[state.view].label;
  const al = $('axis-gizmo-label');
  if (al) al.textContent = VIEW_DEFS[state.view].axisLabel;
  updateStatus();
}

function syncViewModeUI() {
  for (const k of ['solid', 'wire', 'xray']) {
    const b = $('viewmode-' + k);
    if (b) b.classList.toggle('active', state.viewMode === k);
  }
}

function syncGizmoUI() {
  for (const k of ['translate', 'rotate', 'scale']) {
    const b = $('gizmo-' + k);
    if (b) b.classList.toggle('active', state.gizmoMode === k);
  }
  updateStatus();
}

function syncSnapUI() {
  const t = $('snap-toggle');
  if (t) {
    t.classList.toggle('active', state.snap.enabled);
    t.setAttribute('aria-pressed', state.snap.enabled ? 'true' : 'false');
  }
  const st = $('snap-state');
  if (st) st.textContent = state.snap.enabled ? '开' : '关';
  for (const step of [1, 5]) {
    const b = $('snap-step-' + step);
    if (b) b.classList.toggle('active', state.snap.step === step);
  }
  const ang = $('snap-angle');
  if (ang) ang.classList.toggle('on', state.snap.enabled);
  updateStatus();
}

function syncExportUI() {
  for (const f of ['binary', 'ascii']) {
    const b = $('export-format-' + f);
    if (b) b.classList.toggle('active', state.exportFormat === f);
  }
  const sc = $('export-scope');
  if (sc) sc.value = state.exportScope;
}

function syncDemoHint() {
  const hint = $('demo-hint');
  if (!hint) return;
  const show = !!state.demoHintVisible && !state.demoHintDismissed;
  hint.classList.toggle('hidden', !show);
}

/* ---------------------------------------------------------------------
 * Entity library
 * --------------------------------------------------------------------- */
function renderLibrary() {
  const grid = $('library-grid');
  if (!grid) return;
  grid.innerHTML = PRIMITIVE_ORDER.map((type) => {
    const d = PRIMITIVE_DEFS[type];
    return `<button class="lib-tile" id="lib-${type}" data-type="${type}" title="添加${d.label} (${d.en}) 到工作台">
      <span class="lib-plus" aria-hidden="true">＋</span>${typeIconSvg(type)}<span class="lib-label">${d.label}</span>
    </button>`;
  }).join('');
  grid.querySelectorAll('.lib-tile').forEach((btn) => {
    btn.addEventListener('click', () => {
      const obj = addPrimitive(btn.dataset.type);
      if (obj) btn.blur();
    });
  });
}

/* ---------------------------------------------------------------------
 * Outliner
 * --------------------------------------------------------------------- */
function renderOutliner() {
  const host = $('outliner');
  if (!host) return;
  const countEl = $('outliner-count');
  if (countEl) countEl.textContent = String(state.objects.length);
  if (!state.objects.length) {
    host.innerHTML = `<div class="ol-empty">场景为空<br>点击上方「实体库」添加基础几何体</div>`;
    return;
  }
  host.innerHTML = state.objects.map((o) => {
    const role = objectRole(o.id);
    const roleCls = role ? ` selected role-${role.toLowerCase()}` : '';
    const cls = `ol-row${roleCls}${o.visible ? '' : ' is-hidden'}${o.locked ? ' is-locked' : ''}`;
    return `<div class="${cls}" data-id="${o.id}" id="outliner-row-${o.id}" tabindex="0" data-role="${role || ''}">
      <button class="ol-check" data-act="check" title="${role ? '取消选择' : '选择（可多选 A/B）'}" aria-pressed="${role ? 'true' : 'false'}">${role ? '✓' : ''}</button>
      ${role ? `<span class="ol-role ${role === 'A' ? 'ra' : 'rb'}">${role}</span>` : ''}
      <span class="ol-icon">${typeIconSvg(o.type)}</span>
      <span class="ol-name" title="双击重命名">${escapeHtml(o.name)}</span>
      <div class="ol-actions">
        <button class="ol-act${o.visible ? '' : ' on'}" data-act="visible" title="${o.visible ? '隐藏' : '显示'}">${actionIconSvg(o.visible ? 'eye' : 'eyeOff')}</button>
        <button class="ol-act${o.locked ? ' on' : ''}" data-act="lock" title="${o.locked ? '解锁' : '锁定'}">${actionIconSvg(o.locked ? 'lock' : 'unlock')}</button>
        <button class="ol-act" data-act="dup" title="复制">${actionIconSvg('copy')}</button>
        <button class="ol-act danger" data-act="del" title="删除">${actionIconSvg('trash')}</button>
      </div>
    </div>`;
  }).join('');

  host.querySelectorAll('.ol-row').forEach((row) => {
    const id = row.dataset.id;
    row.addEventListener('click', (e) => {
      if (e.target.closest('.ol-rename')) return;
      const actBtn = e.target.closest('[data-act]');
      if (actBtn) {
        e.stopPropagation();
        const act = actBtn.dataset.act;
        if (act === 'check') toggleSelect(id);
        else if (act === 'visible') toggleVisible(id);
        else if (act === 'lock') toggleLock(id);
        else if (act === 'dup') duplicateObject(id);
        else if (act === 'del') deleteObject(id);
        return;
      }
      if (e.shiftKey || e.ctrlKey || e.metaKey) toggleSelect(id);
      else selectSingle(id);
    });
    row.addEventListener('dblclick', (e) => {
      if (e.target.closest('.ol-name')) {
        e.preventDefault();
        startOutlinerRename(id);
      }
    });
    row.addEventListener('keydown', (e) => {
      if (e.target !== row) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectSingle(id); }
      else if (e.key === 'F2') { e.preventDefault(); startOutlinerRename(id); }
    });
  });
}

function startOutlinerRename(id) {
  const obj = getObject(id);
  const row = document.getElementById(`outliner-row-${id}`);
  if (!obj || !row) return;
  const nameEl = row.querySelector('.ol-name');
  if (!nameEl) return;
  const input = document.createElement('input');
  input.className = 'ol-rename';
  input.value = obj.name;
  input.maxLength = 48;
  nameEl.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (commit) => {
    if (done) return;
    done = true;
    const val = input.value;
    if (commit) {
      const ok = renameObject(id, val);
      if (!ok) renderOutliner();
    } else {
      renderOutliner();
    }
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  input.addEventListener('blur', () => finish(true));
  input.addEventListener('click', (e) => e.stopPropagation());
  input.addEventListener('dblclick', (e) => e.stopPropagation());
}

/* ---------------------------------------------------------------------
 * Property inspector
 * --------------------------------------------------------------------- */
function emptyInspectorHTML() {
  return `<div class="insp-empty">
    <svg class="insp-empty-art" viewBox="0 0 120 120" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <defs>
        <linearGradient id="ie-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ffb454" stop-opacity=".75"/><stop offset="1" stop-color="#4fc8ff" stop-opacity=".25"/>
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="46" stroke="#1d2e48" stroke-width="1.5" stroke-dasharray="4 6"/>
      <path d="M60 24 92 41v38L60 96 28 79V41z" stroke="url(#ie-grad)" stroke-width="2.2"/>
      <path d="M28 41l32 17 32-17M60 58v38" stroke="url(#ie-grad)" stroke-width="1.8"/>
      <rect x="41" y="49" width="10" height="10" rx="2" fill="#ffb454" fill-opacity=".25" stroke="#ffb454" stroke-width="1.4"/>
      <circle cx="82" cy="57" r="5.5" stroke="#4fc8ff" stroke-width="1.5"/>
      <path d="M74 74h14M81 67v14" stroke="#3a557f" stroke-width="1.5"/>
    </svg>
    <div class="insp-empty-title">未选中实体</div>
    <div class="insp-empty-sub">在视口中点击任意实体，或在大纲中勾选，即可在这里精确编辑参数。</div>
    <div class="insp-empty-tips">
      <span><b>点击</b> 选中实体并显示三轴手柄</span>
      <span><b>Shift+点击</b> 多选 A / B 进行 CSG 布尔</span>
      <span><b>G / R / S</b> 切换移动、旋转、缩放手柄</span>
    </div>
  </div>`;
}

function axisFieldHtml(group, axis, value, opts = {}) {
  const step = opts.step || '1';
  const min = opts.min !== undefined ? `min="${opts.min}"` : '';
  const dis = opts.disabled ? 'disabled' : '';
  const idMap = { position: 'pos', rotation: 'rot', scale: 'scale' };
  return `<div class="field">
    <span class="field-axis ${axis}">${axis.toUpperCase()}</span>
    <input type="number" class="field-input" id="insp-${idMap[group]}-${axis}" data-group="${group}" data-axis="${axis}" step="${step}" ${min} ${dis} value="${formatNumber(value, group === 'scale' ? 3 : 2)}" aria-label="${group} ${axis.toUpperCase()}">
  </div>`;
}

function renderInspector() {
  const host = $('inspector');
  if (!host) return;
  UI.inspectorRefs = null;
  const obj = activeObject();
  if (!obj) {
    host.innerHTML = emptyInspectorHTML();
    return;
  }
  const def = PRIMITIVE_DEFS[obj.type] || PRIMITIVE_DEFS.csg;
  const disabled = obj.locked ? 'disabled' : '';
  const selObjs = state.selection.map(getObject).filter(Boolean);
  const roleTabs = selObjs.length === 2
    ? `<div class="insp-role-tabs">` + selObjs.map((o, i) => {
        const r = i === 0 ? 'A' : 'B';
        return `<button class="insp-role-tab ${i === 0 ? 'ra' : 'rb'}${o.id === obj.id ? ' active' : ''}" data-role-tab="${o.id}" title="查看 ${r} ${i === 0 ? '主体' : '工具体'}：${escapeHtml(o.name)}"><b>${r}</b><span class="rt-name">${escapeHtml(o.name)}</span></button>`;
      }).join('') + `</div>`
    : '';

  const lockBanner = obj.locked
    ? `<div class="insp-lock-banner">${actionIconSvg('lock')}<span>实体已锁定：解锁后才能变换、改参数或参与布尔运算</span></div>`
    : '';

  // --- geometry parameters section ---
  let dimsHtml = '';
  if (obj.params && def.fields && def.fields.length) {
    dimsHtml = def.fields.map((f) => {
      const unit = f.unit ? `<span class="field-unit">${f.unit}</span>` : '';
      return `<div class="insp-row">
        <span class="insp-row-label" title="${f.label}">${f.label}</span>
        <div class="field" style="flex:1 1 auto">
          <input type="number" class="field-input plain${f.unit ? ' has-unit' : ''}" id="insp-param-${f.k}" data-param="${f.k}" min="${f.min}" max="${f.max}" step="${f.step}" ${disabled} value="${formatNumber(obj.params[f.k], f.int ? 0 : 2)}" aria-label="${f.label}">
          ${unit}
        </div>
      </div>`;
    }).join('');
  } else if (obj.baked) {
    dimsHtml = `<div class="insp-note">该实体由 <b>BSP CSG 布尔运算</b> 生成，几何已烘焙为封闭三角网格；可继续与其他实体再次布尔、变换、缩放或导出 STL。</div>`;
  }

  const surfaceBtns = SURFACE_DEFS.map((s) =>
    `<button class="seg-btn${obj.surface === s.key ? ' active' : ''}" data-surface="${s.key}" ${disabled} title="${s.label}材质">${s.label}</button>`
  ).join('');
  const swatches = COLOR_SWATCHES.map((c) =>
    `<button class="swatch${(obj.hint !== 'cutter' && obj.color.toLowerCase() === c) ? ' active' : ''}" data-color="${c}" style="background:${c}" title="${c}" ${disabled}></button>`
  ).join('');
  const shownColor = obj.hint === 'cutter' ? '#ff465c' : obj.color;

  host.innerHTML = `
    <div class="insp-head">
      <span class="insp-type-chip">${typeIconSvg(obj.type)}${def.label} · ${def.en}</span>
      ${roleTabs}
    </div>
    ${lockBanner}

    <div class="insp-sec">
      <div class="insp-sec-title"><span>基本信息</span><em>IDENTITY</em></div>
      <div class="insp-row">
        <span class="insp-row-label">名称</span>
        <input class="insp-name-input" id="insp-name" maxlength="48" spellcheck="false" value="${escapeHtml(obj.name)}" ${disabled}>
      </div>
    </div>

    <div class="insp-sec">
      <div class="insp-sec-title"><span>变换</span><em>TRANSFORM · mm / °</em></div>
      <div class="insp-row">
        <span class="insp-row-label">位置</span>
        <div class="insp-grid3">
          ${axisFieldHtml('position', 'x', obj.position.x, { step: 1, disabled: obj.locked })}
          ${axisFieldHtml('position', 'y', obj.position.y, { step: 1, disabled: obj.locked })}
          ${axisFieldHtml('position', 'z', obj.position.z, { step: 1, disabled: obj.locked })}
        </div>
      </div>
      <div class="insp-row">
        <span class="insp-row-label">旋转 °</span>
        <div class="insp-grid3">
          ${axisFieldHtml('rotation', 'x', obj.rotation.x, { step: 5, disabled: obj.locked })}
          ${axisFieldHtml('rotation', 'y', obj.rotation.y, { step: 5, disabled: obj.locked })}
          ${axisFieldHtml('rotation', 'z', obj.rotation.z, { step: 5, disabled: obj.locked })}
        </div>
      </div>
      <div class="insp-row">
        <span class="insp-row-label">缩放</span>
        <div class="insp-grid3">
          ${axisFieldHtml('scale', 'x', obj.scale.x, { step: 0.05, min: 0.02, disabled: obj.locked })}
          ${axisFieldHtml('scale', 'y', obj.scale.y, { step: 0.05, min: 0.02, disabled: obj.locked })}
          ${axisFieldHtml('scale', 'z', obj.scale.z, { step: 0.05, min: 0.02, disabled: obj.locked })}
        </div>
      </div>
    </div>

    <div class="insp-sec">
      <div class="insp-sec-title"><span>尺寸与参数</span><em>DIMENSIONS</em></div>
      ${dimsHtml}
    </div>

    <div class="insp-sec">
      <div class="insp-sec-title"><span>材质</span><em>MATERIAL</em></div>
      <div class="insp-row">
        <span class="insp-row-label">表面</span>
        <div class="seg material-seg" id="insp-surface-seg" role="group" aria-label="表面材质">${surfaceBtns}</div>
      </div>
      <div class="color-row">
        <input type="color" class="color-native" id="insp-color-native" value="${shownColor}" ${disabled} title="选择材质颜色" aria-label="材质颜色">
        <div class="field" style="flex:1 1 auto">
          <input type="text" class="field-input plain hex-input" id="insp-color-hex" maxlength="7" spellcheck="false" value="${shownColor.toUpperCase()}" ${disabled} aria-label="十六进制颜色">
        </div>
      </div>
      <div class="swatches" id="insp-swatches">${swatches}</div>
    </div>

    <div class="insp-sec">
      <div class="insp-sec-title"><span>统计</span><em>STATISTICS</em></div>
      <div class="insp-stats">
        <div class="insp-stat"><span class="k">三角面数</span><span class="v" id="insp-stat-tri">0</span></div>
        <div class="insp-stat"><span class="k">局部尺寸 W×D×H</span><span class="v" id="insp-stat-local">—</span></div>
        <div class="insp-stat wide"><span class="k">世界包围盒 W×D×H (mm)</span><span class="v amber" id="insp-stat-world">—</span></div>
      </div>
    </div>

    <div class="insp-actions">
      <button class="insp-btn" id="insp-btn-dup" title="复制实体 (Ctrl+D)" ${obj.locked ? 'disabled' : ''}>${actionIconSvg('copy')}<span>复制</span></button>
      <button class="insp-btn" id="insp-btn-visible" title="${obj.visible ? '隐藏实体' : '显示实体'}">${actionIconSvg(obj.visible ? 'eye' : 'eyeOff')}<span>${obj.visible ? '隐藏' : '显示'}</span></button>
      <button class="insp-btn" id="insp-btn-lock" title="${obj.locked ? '解锁实体' : '锁定实体'}">${actionIconSvg(obj.locked ? 'lock' : 'unlock')}<span>${obj.locked ? '解锁' : '锁定'}</span></button>
      <button class="insp-btn danger" id="insp-btn-del" title="删除实体 (Delete)" ${obj.locked ? 'disabled' : ''}>${actionIconSvg('trash')}<span>删除</span></button>
    </div>
  `;

  /* ---------------- bindings ---------------- */
  const refs = {
    objId: obj.id,
    nameInput: $('insp-name'),
    posInputs: {}, rotInputs: {}, scaleInputs: {}, paramInputs: {},
    colorNative: $('insp-color-native'),
    hexInput: $('insp-color-hex'),
    statTri: $('insp-stat-tri'),
    statLocal: $('insp-stat-local'),
    statWorld: $('insp-stat-world'),
  };
  UI.inspectorRefs = refs;

  // role tabs
  host.querySelectorAll('[data-role-tab]').forEach((b) => {
    b.addEventListener('click', () => setActive(b.dataset.roleTab));
  });

  // name
  const nameInput = refs.nameInput;
  if (nameInput) {
    nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); nameInput.blur(); }
      else if (e.key === 'Escape') { nameInput.value = obj.name; nameInput.blur(); }
    });
    nameInput.addEventListener('change', () => {
      if (!renameObject(obj.id, nameInput.value)) nameInput.value = obj.name;
    });
  }

  // transform fields
  for (const group of ['position', 'rotation', 'scale']) {
    const map = group === 'position' ? refs.posInputs : group === 'rotation' ? refs.rotInputs : refs.scaleInputs;
    for (const axis of ['x', 'y', 'z']) {
      const inp = document.getElementById(`insp-${group === 'position' ? 'pos' : group === 'rotation' ? 'rot' : 'scale'}-${axis}`);
      if (!inp) continue;
      map[axis] = inp;
      if (obj.locked) continue;
      const label = `${GIZMO_LABELS[group === 'position' ? 'translate' : group === 'rotation' ? 'rotate' : 'scale']}（${group === 'position' ? '位置' : group === 'rotation' ? '旋转' : '缩放'} ${axis.toUpperCase()}）`;
      bindLiveNumber(inp, {
        label,
        live: (v) => { setObjectTransformValue(obj, group, axis, v); },
        commit: (v) => { setObjectTransformValue(obj, group, axis, v); },
        display: () => formatNumber(obj[group][axis], group === 'scale' ? 3 : 2),
        afterCommit: () => { updateStatsUI(); },
      });
    }
  }

  // parameter fields
  if (obj.params && def.fields) {
    for (const f of def.fields) {
      const inp = document.getElementById(`insp-param-${f.k}`);
      if (!inp) continue;
      refs.paramInputs[f.k] = inp;
      if (obj.locked) continue;
      bindLiveNumber(inp, {
        label: `修改参数 · ${f.label}`,
        live: (v) => { const c = clampFieldValue(f, v); if (c !== null) setObjectParam(obj, f.k, c); },
        commit: (v) => { const c = clampFieldValue(f, v); if (c !== null) setObjectParam(obj, f.k, c); },
        display: () => formatNumber(obj.params[f.k], f.int ? 0 : 2),
        afterCommit: () => { updateInspectorGeometryStats(); },
      });
    }
  }

  // surface buttons
  host.querySelectorAll('[data-surface]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (obj.locked) return;
      const before = snapshotState();
      setObjectSurface(obj, btn.dataset.surface);
      historyRecord(before, `修改材质 · ${SURFACE_DEFS.find((s) => s.key === btn.dataset.surface).label}`);
      renderInspector();
    });
  });

  // color inputs
  if (refs.colorNative) {
    let colorSnap = null;
    refs.colorNative.addEventListener('focus', () => { colorSnap = snapshotState(); });
    refs.colorNative.addEventListener('input', () => {
      if (obj.locked) return;
      setObjectColor(obj, refs.colorNative.value);
      if (refs.hexInput) refs.hexInput.value = obj.color.toUpperCase();
    });
    refs.colorNative.addEventListener('change', () => {
      if (obj.locked) return;
      setObjectColor(obj, refs.colorNative.value);
      historyRecord(colorSnap || snapshotState(), '修改颜色');
      colorSnap = snapshotState();
      renderInspector();
    });
  }
  if (refs.hexInput) {
    refs.hexInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); refs.hexInput.blur(); }
      else if (e.key === 'Escape') { refs.hexInput.value = (obj.hint === 'cutter' ? '#ff465c' : obj.color).toUpperCase(); refs.hexInput.blur(); }
    });
    refs.hexInput.addEventListener('change', () => {
      if (obj.locked) return;
      const norm = normalizeHex(refs.hexInput.value);
      if (!norm) {
        refs.hexInput.value = (obj.hint === 'cutter' ? '#ff465c' : obj.color).toUpperCase();
        toast('颜色格式无效，请输入 #RRGGBB', 'warn', 2000);
        return;
      }
      const before = snapshotState();
      setObjectColor(obj, norm);
      historyRecord(before, '修改颜色');
      renderInspector();
    });
  }
  host.querySelectorAll('.swatch').forEach((sw) => {
    sw.addEventListener('click', () => {
      if (obj.locked) return;
      const before = snapshotState();
      setObjectColor(obj, sw.dataset.color);
      historyRecord(before, '修改颜色');
      renderInspector();
    });
  });

  // actions
  const bDup = $('insp-btn-dup');
  const bVis = $('insp-btn-visible');
  const bLock = $('insp-btn-lock');
  const bDel = $('insp-btn-del');
  if (bDup) bDup.addEventListener('click', () => duplicateObject(obj.id));
  if (bVis) bVis.addEventListener('click', () => toggleVisible(obj.id));
  if (bLock) bLock.addEventListener('click', () => toggleLock(obj.id));
  if (bDel) bDel.addEventListener('click', () => deleteObject(obj.id));

  updateInspectorGeometryStats();
}

function bindLiveNumber(input, opts) {
  let snap = null;
  input.addEventListener('focus', () => { snap = snapshotState(); });
  input.addEventListener('input', () => {
    const v = parseFloat(input.value);
    if (!Number.isFinite(v)) return;
    opts.live(v);
  });
  input.addEventListener('change', () => {
    const v = parseFloat(input.value);
    if (!Number.isFinite(v)) {
      input.value = opts.display();
      return;
    }
    opts.commit(v);
    opts.live(v);
    historyRecord(snap || snapshotState(), opts.label);
    snap = snapshotState();
    input.value = opts.display();
    if (opts.afterCommit) opts.afterCommit();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
    else if (e.key === 'Escape') { e.preventDefault(); input.value = opts.display(); input.blur(); }
  });
}

function setInputIfIdle(input, value) {
  if (!input) return;
  if (document.activeElement === input) return;
  input.value = value;
}

function updateInspectorTransformValues() {
  const refs = UI.inspectorRefs;
  if (!refs) return;
  const obj = getObject(refs.objId);
  if (!obj) return;
  for (const axis of ['x', 'y', 'z']) {
    setInputIfIdle(refs.posInputs[axis], formatNumber(obj.position[axis], 2));
    setInputIfIdle(refs.rotInputs[axis], formatNumber(obj.rotation[axis], 2));
    setInputIfIdle(refs.scaleInputs[axis], formatNumber(obj.scale[axis], 3));
  }
}

function updateInspectorGeometryStats() {
  const refs = UI.inspectorRefs;
  if (!refs) return;
  const obj = getObject(refs.objId);
  if (!obj || !obj.mesh) return;
  if (refs.statTri) refs.statTri.textContent = formatInt(obj.triangleCount);
  const geo = obj.mesh.geometry;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (refs.statLocal) {
    const sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y, sz = bb.max.z - bb.min.z;
    refs.statLocal.textContent = `${sx.toFixed(1)} × ${sz.toFixed(1)} × ${sy.toFixed(1)} mm`;
  }
  const wb = computeObjectWorldBox(obj);
  if (refs.statWorld) {
    refs.statWorld.textContent = wb ? `${wb.w.toFixed(1)} × ${wb.d.toFixed(1)} × ${wb.h.toFixed(1)} mm` : '—';
  }
}

/* ---------------------------------------------------------------------
 * CSG panel
 * --------------------------------------------------------------------- */
function renderCSGPanel() {
  const host = $('csg-panel');
  if (!host) return;
  const A = state.selection[0] ? getObject(state.selection[0]) : null;
  const B = state.selection[1] ? getObject(state.selection[1]) : null;
  const engineReady = typeof runBoolean === 'function';
  const lockedBlock = !!((A && A.locked) || (B && B.locked));
  const ready = !!(A && B) && !lockedBlock && engineReady;

  const slotHtml = (obj, role) => {
    const filled = obj ? ' filled' : '';
    const roleLabel = role === 'A' ? '主体 · 保留 / 被减' : '工具体 · 切割 / 合并';
    return `<div class="csg-slot slot-${role.toLowerCase()}${filled}">
      <span class="slot-tag">${role}</span>
      <div class="slot-body">
        <span class="slot-role">${roleLabel}</span>
        <span class="slot-name" title="${obj ? escapeHtml(obj.name) : ''}">${obj ? escapeHtml(obj.name) : '未选择'}</span>
      </div>
    </div>`;
  };

  let note;
  let noteCls = '';
  if (!state.objects.length) {
    note = '工作台为空：先从左侧实体库添加两个相交实体，再执行布尔运算。';
  } else if (!A) {
    note = '在视口中 <b>Shift+点击</b> 两个相交实体，或勾选大纲左侧复选框选择 <b class="role-a-txt">A</b>、<b class="role-b-txt">B</b>。';
  } else if (!B) {
    note = `已选择 <b class="role-a-txt">A</b>：${escapeHtml(A.name)}；再 <b>Shift+点击</b>（或勾选）选择 <b class="role-b-txt">B</b> 工具体。`;
  } else if (lockedBlock) {
    note = `实体已锁定：解锁 <b>${escapeHtml((A.locked ? A : B).name)}</b> 后才能执行布尔运算。`;
    noteCls = ' warn';
  } else if (!engineReady) {
    note = 'CSG 内核未加载。';
  } else if (A && B) {
    const cutterNote = B.hint === 'cutter' ? '（B 为红色待切除提示体）' : (A.hint === 'cutter' ? '（A 为红色提示体）' : '');
    note = `就绪：<b class="role-a-txt">A ${escapeHtml(A.name)}</b> 与 <b class="role-b-txt">B ${escapeHtml(B.name)}</b>${cutterNote} —— 选择下方运算，真实切割网格。`;
  }

  host.innerHTML = `
    <div class="csg-slots">${slotHtml(A, 'A')}${slotHtml(B, 'B')}</div>
    <div class="csg-ops" role="group" aria-label="CSG 布尔运算">
      <button class="csg-op union${ready ? '' : ''}" id="csg-union" data-op="union" title="并集 A ∪ B：融合为一个无缝单一体壳" ${ready ? '' : 'disabled'}>
        ${CSG_OP_ICONS.union}<span class="op-name">并集</span><span class="op-sub">A ∪ B</span>
      </button>
      <button class="csg-op subtract${ready ? ' csg-cta' : ''}" id="csg-subtract" data-op="subtract" title="差集 A − B：从 A 中真实挖除 B 的体积" ${ready ? '' : 'disabled'}>
        ${CSG_OP_ICONS.subtract}<span class="op-name">差集</span><span class="op-sub">A − B</span>
      </button>
      <button class="csg-op intersect" id="csg-intersect" data-op="intersect" title="交集 A ∩ B：仅保留两实体重叠公共内核" ${ready ? '' : 'disabled'}>
        ${CSG_OP_ICONS.intersect}<span class="op-name">交集</span><span class="op-sub">A ∩ B</span>
      </button>
    </div>
    <div class="csg-note${noteCls}" id="csg-note">${note}</div>
  `;

  host.querySelectorAll('.csg-op').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      if (typeof runBoolean === 'function') runBoolean(btn.dataset.op);
    });
  });
}

/* ---------------------------------------------------------------------
 * Shortcuts modal
 * --------------------------------------------------------------------- */
function openShortcuts() {
  const m = $('shortcuts-modal');
  if (!m) return;
  m.classList.remove('hidden');
  UI.modalOpen = true;
}
function closeShortcuts() {
  const m = $('shortcuts-modal');
  if (!m) return;
  m.classList.add('hidden');
  UI.modalOpen = false;
}

/* ---------------------------------------------------------------------
 * Global UI event wiring
 * --------------------------------------------------------------------- */
function isTypingTarget(t) {
  if (!t) return false;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
}

function initGlobalKeydown() {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (UI.modalOpen) { closeShortcuts(); return; }
      if (isTypingTarget(e.target)) return;
      clearSelection();
      return;
    }
    if (isTypingTarget(e.target)) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = (e.key || '').toLowerCase();
    if (mod && k === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
      return;
    }
    if (mod && k === 'y') { e.preventDefault(); redo(); return; }
    if (mod && k === 'd') { e.preventDefault(); duplicateSelected(); return; }
    if (mod || e.altKey) return;

    if (k === 'g' || k === 'w') setGizmoMode('translate');
    else if (k === 'e') setGizmoMode('rotate');
    else if (k === 'r') {
      // 旋转（R）：若已处于旋转模式，再按 R 切换为缩放，兼容“S / R 缩放”的习惯
      if (state.gizmoMode === 'rotate') setGizmoMode('scale');
      else setGizmoMode('rotate');
    }
    else if (k === 's') setGizmoMode('scale');
    else if (k === 'delete' || k === 'backspace') { e.preventDefault(); deleteSelected(); }
    else if (k === 'f') frameSelected();
    else if (k === '1') setView('persp');
    else if (k === '2') setView('top');
    else if (k === '3') setView('front');
    else if (k === '4') setView('right');
    else if (k === '?') openShortcuts();
  });
}

function initUI() {
  renderLibrary();
  renderOutliner();
  renderInspector();
  renderCSGPanel();

  // view buttons
  for (const k of ['persp', 'top', 'front', 'right']) {
    const b = $('view-' + k);
    if (b) b.addEventListener('click', () => setView(k));
  }
  // view mode buttons
  for (const k of ['solid', 'wire', 'xray']) {
    const b = $('viewmode-' + k);
    if (b) b.addEventListener('click', () => setViewMode(k));
  }
  // gizmo mode buttons
  for (const k of ['translate', 'rotate', 'scale']) {
    const b = $('gizmo-' + k);
    if (b) b.addEventListener('click', () => setGizmoMode(k));
  }
  // snap
  const snapToggle = $('snap-toggle');
  if (snapToggle) snapToggle.addEventListener('click', () => setSnap(!state.snap.enabled));
  for (const step of [1, 5]) {
    const b = $('snap-step-' + step);
    if (b) b.addEventListener('click', () => setSnap(state.snap.enabled, step));
  }

  // undo / redo
  const bUndo = $('btn-undo');
  const bRedo = $('btn-redo');
  if (bUndo) bUndo.addEventListener('click', () => undo());
  if (bRedo) bRedo.addEventListener('click', () => redo());

  // demo hint close
  const hintClose = $('demo-hint-close');
  if (hintClose) {
    hintClose.addEventListener('click', () => {
      state.demoHintDismissed = true;
      syncDemoHint();
    });
  }

  // export controls
  for (const f of ['binary', 'ascii']) {
    const b = $('export-format-' + f);
    if (b) b.addEventListener('click', () => { state.exportFormat = f; syncExportUI(); });
  }
  const scopeSel = $('export-scope');
  if (scopeSel) scopeSel.addEventListener('change', () => { state.exportScope = scopeSel.value; });
  const bExport = $('btn-export');
  if (bExport) {
    bExport.addEventListener('click', () => {
      if (typeof exportSTL === 'function') exportSTL();
    });
  }

  // new / demo
  const bNew = $('btn-new');
  if (bNew) bNew.addEventListener('click', () => { if (typeof clearWorkbench === 'function') clearWorkbench(); });
  const bDemo = $('btn-demo');
  if (bDemo) bDemo.addEventListener('click', () => { if (typeof loadDemoScene === 'function') loadDemoScene(false); });

  // shortcuts modal
  const bHelp = $('btn-shortcuts');
  if (bHelp) bHelp.addEventListener('click', openShortcuts);
  const bClose = $('shortcuts-close');
  if (bClose) bClose.addEventListener('click', closeShortcuts);
  const modal = $('shortcuts-modal');
  if (modal) modal.addEventListener('click', (e) => { if (e.target === modal) closeShortcuts(); });

  initGlobalKeydown();

  syncViewUI();
  syncViewModeUI();
  syncGizmoUI();
  syncSnapUI();
  syncExportUI();
  updateUndoRedoUI();
  updateStatsUI();
  updateStatus();
  syncDemoHint();
}