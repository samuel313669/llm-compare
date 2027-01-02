/* ============================================================
   填写预览态：实时联动表单渲染、DOM 增量同步、校验错误标注、提交凭证
   ============================================================ */

function ensurePreviewFresh() {
  const p = state.preview;
  const stale = !p.values || p.rev !== state.schemaRev;
  if (stale) {
    p.values = buildInitialValues(state.schema);
    p.evalResult = null;
    p.errors = [];
    p.showErrors = false;
    p.prevVisible = {};
    p.startedAt = performance.now();
    p.rev = state.schemaRev;
  }
  if (!p.values) p.values = buildInitialValues(state.schema);
  recomputePreview();
  if (typeof p.startedAt !== 'number') p.startedAt = performance.now();
}

function recomputePreview() {
  const schema = state.schema;
  const p = state.preview;
  if (!p.values) p.values = buildInitialValues(schema);
  p.values = ensureValuesShape(schema, p.values);
  const er = evaluateForm(schema, p.values);
  p.values = er.values;
  p.evalResult = er;
  p.errors = validateFormValues(schema, er);
  p.rev = state.schemaRev;
  return er;
}

function visibleMapFromEval(er) {
  const map = {};
  for (const f of state.schema.fields || []) {
    if (f.type === 'section') continue;
    const st = er.states[f.key];
    map[f.key] = st ? !!st.visible : true;
  }
  return map;
}

function collectPreviewStats(er) {
  const schema = state.schema;
  const values = er.values || {};
  let totalData = 0;
  let visibleFields = 0;
  let requiredCount = 0;
  let scalarVisible = 0;
  let scalarFilled = 0;
  let subRows = 0;
  let subCount = 0;
  for (const f of schema.fields || []) {
    if (f.type === 'section') continue;
    totalData += 1;
    const st = er.states[f.key] || { visible: true, required: !!f.required, disabled: false };
    if (!st.visible) continue;
    visibleFields += 1;
    const computed = er.computed.has(f.key);
    if (st.required && !computed) requiredCount += 1;
    if (f.type === 'subtable') {
      subCount += 1;
      subRows += Array.isArray(values[f.key]) ? values[f.key].length : 0;
      continue;
    }
    if (computed) continue;
    scalarVisible += 1;
    const v = values[f.key];
    let filled = false;
    if (f.type === 'switch') filled = !!v;
    else if (f.type === 'checkbox') filled = Array.isArray(v) && v.length > 0;
    else if (f.type === 'rate') filled = toNum(v) > 0;
    else filled = !isBlankValue(v);
    if (filled) scalarFilled += 1;
  }
  const pct = scalarVisible ? Math.round((scalarFilled / scalarVisible) * 100) : 100;
  return {
    totalData, visibleFields, requiredCount, scalarVisible, scalarFilled, subRows, subCount, pct,
    activeRules: er.activeRules.length, errs: state.preview.errors.length
  };
}

/* ---------------- 控件渲染 ---------------- */

function formatPvNum(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return '';
  return num.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function pvBadgeFx() {
  return `<span class="pv-badge pv-badge-fx">${icon('zap', 11)} 自动计算</span>`;
}

function renderPreviewControl(f, value, st, computed) {
  const key = esc(f.key);
  const dis = (st.disabled || computed) ? ' disabled' : '';
  const ph = esc(f.placeholder || '');
  if (f.type === 'text') {
    return `<input id="pv_${key}" class="inp pv-input" type="text" data-pkey="${key}" value="${esc(value)}" placeholder="${ph || '请输入内容'}" maxlength="200" autocomplete="off"${dis}>`;
  }
  if (f.type === 'textarea') {
    return `<textarea id="pv_${key}" class="inp inp-area pv-input" rows="${f.rows || 3}" data-pkey="${key}" placeholder="${ph || '请输入内容'}"${dis}>${esc(value)}</textarea>`;
  }
  if (f.type === 'number') {
    const numVal = value === '' || value === null || value === undefined ? '' : String(value);
    const minAttr = f.min !== null && f.min !== undefined ? ` min="${f.min}"` : '';
    const maxAttr = f.max !== null && f.max !== undefined ? ` max="${f.max}"` : '';
    return `<div class="pv-number${computed ? ' is-computed-box' : ''}">
      <input id="pv_${key}" class="inp pv-input pv-num-input" type="number" step="any" data-pkey="${key}" value="${esc(numVal)}" placeholder="${ph || (computed ? '自动计算' : '请输入数字')}" autocomplete="off"${minAttr}${maxAttr}${dis}>
      ${f.unit ? `<span class="pv-unit">${esc(f.unit)}</span>` : ''}
      ${computed ? `<span class="pv-fx-flag" title="由联动公式自动计算，只读">${icon('zap', 12)} ƒx</span>` : ''}
    </div>`;
  }
  if (f.type === 'select') {
    const cur = String(value ?? '');
    const opts = f.options || [];
    const hasCur = opts.some((o) => o.value === cur);
    return `<select id="pv_${key}" class="inp pv-input pv-select" data-pkey="${key}"${dis}>
      <option value=""${cur === '' ? ' selected' : ''}>${esc(f.placeholder || '请选择')}</option>
      ${!hasCur && cur !== '' ? `<option value="${esc(cur)}" selected>${esc(cur)}</option>` : ''}
      ${opts.map((o) => `<option value="${esc(o.value)}"${o.value === cur ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}
    </select>`;
  }
  if (f.type === 'radio') {
    const cur = String(value ?? '');
    return `<div class="pv-choices" role="radiogroup" aria-label="${esc(f.label)}">
      ${(f.options || []).map((o) => `<label class="pv-choice${cur === o.value ? ' is-on' : ''}">
        <input type="radio" name="pv_${key}" data-pkey="${key}" value="${esc(o.value)}"${cur === o.value ? ' checked' : ''}${dis}>
        <span class="pv-choice-dot"></span><span>${esc(o.label)}</span>
      </label>`).join('')}
    </div>`;
  }
  if (f.type === 'checkbox') {
    const arr = Array.isArray(value) ? value.map(String) : [];
    return `<div class="pv-choices" role="group" aria-label="${esc(f.label)}">
      ${(f.options || []).map((o) => {
        const on = arr.includes(o.value);
        return `<label class="pv-choice${on ? ' is-on' : ''}">
          <input type="checkbox" data-pkey="${key}" data-pvalue="${esc(o.value)}" value="${esc(o.value)}"${on ? ' checked' : ''}${dis}>
          <span class="pv-choice-box">${icon('check', 11)}</span><span>${esc(o.label)}</span>
        </label>`;
      }).join('')}
    </div>`;
  }
  if (f.type === 'date') {
    return `<input id="pv_${key}" class="inp pv-input pv-date" type="date" data-pkey="${key}" value="${esc(value)}"${dis}>`;
  }
  if (f.type === 'rate') {
    const max = f.maxStars || 5;
    const val = Math.max(0, Math.min(max, toNum(value)));
    const stars = [];
    for (let i = 1; i <= max; i++) {
      const on = i <= val;
      stars.push(`<button type="button" class="pv-star-btn${on ? ' is-on' : ''}" data-action="preview-set-rate" data-key="${key}" data-value="${i}" title="${i} 星" aria-label="${i} 星"${st.disabled ? ' disabled' : ''}>${icon(on ? 'starFill' : 'star', 24)}</button>`);
    }
    return `<div class="pv-rate-wrap">
      <div class="pv-rate" data-prate="${key}">${stars.join('')}</div>
      <span class="pv-rate-val" data-pv-rate-val="${key}">${val ? `${val} / ${max}` : '未评分'}</span>
    </div>`;
  }
  if (f.type === 'switch') {
    const on = !!value;
    return `<label class="pv-switch${on ? ' is-on' : ''}${st.disabled ? ' is-disabled' : ''}">
      <input type="checkbox" data-pkey="${key}"${on ? ' checked' : ''}${dis}>
      <span class="pv-switch-track"><i></i></span>
      <b data-pws-text="${key}">${esc(on ? (f.onText || '开启') : (f.offText || '关闭'))}</b>
    </label>`;
  }
  return '';
}

function renderPreviewSubtable(f, er) {
  const st = er.states[f.key] || { visible: true, required: !!f.required, disabled: false };
  const cols = f.columns || [];
  const rows = Array.isArray(er.values[f.key]) ? er.values[f.key] : [];
  const computedCols = cols.filter((c) => er.computed.has(`${f.key}.${c.key}`));
  const headHtml = cols.map((c) => {
    const isComputed = er.computed.has(`${f.key}.${c.key}`);
    return `<th style="min-width:${Math.max(78, Math.round((c.width || 100) * 0.9))}px">${esc(c.label)}${c.required && !isComputed ? '<em class="pv-th-req">*</em>' : ''}${isComputed ? '<em class="col-fx">ƒx</em>' : ''}</th>`;
  }).join('');

  let bodyHtml;
  if (!rows.length) {
    bodyHtml = `<tr><td class="pv-sub-empty" colspan="${cols.length + 2}">${icon('table', 16)} ${st.required ? '必填明细表，请至少添加一行明细' : '暂无明细行，点击下方「添加一行明细」开始填写'}</td></tr>`;
  } else {
    bodyHtml = rows.map((row, ri) => {
      const cells = cols.map((c) => {
        const isComputed = er.computed.has(`${f.key}.${c.key}`);
        const val = row ? row[c.key] : '';
        if (isComputed) {
          const disp = val === '' || val === null || val === undefined ? '—' : formatPvNum(val);
          return `<td class="pv-sub-td"><div class="pv-cell-computed" data-pcell-computed="${esc(f.key)}:${ri}:${esc(c.key)}">${esc(disp)}</div></td>`;
        }
        let ctrl;
        const common = `data-pkey="${esc(f.key)}" data-row="${ri}" data-col="${esc(c.key)}"${st.disabled ? ' disabled' : ''} aria-label="第 ${ri + 1} 行 ${esc(c.label)}"`;
        if (c.type === 'number') {
          const minA = c.min !== null && c.min !== undefined ? ` min="${c.min}"` : '';
          const maxA = c.max !== null && c.max !== undefined ? ` max="${c.max}"` : '';
          ctrl = `<input class="inp inp-sm pv-input pv-cell-input" type="number" step="any" ${common} value="${val === '' || val === null || val === undefined ? '' : esc(String(val))}" placeholder="${esc(c.placeholder || '—')}" autocomplete="off"${minA}${maxA}>`;
        } else if (c.type === 'select') {
          const cur = String(val ?? '');
          ctrl = `<select class="inp inp-sm pv-input pv-cell-input" ${common}>
            <option value="">${c.required ? '请选择' : '（空）'}</option>
            ${(c.options || []).map((o) => `<option value="${esc(o.value)}"${o.value === cur ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}
          </select>`;
        } else if (c.type === 'date') {
          ctrl = `<input class="inp inp-sm pv-input pv-cell-input" type="date" ${common} value="${esc(val || '')}">`;
        } else {
          ctrl = `<input class="inp inp-sm pv-input pv-cell-input" type="text" ${common} value="${esc(val || '')}" placeholder="${esc(c.placeholder || '')}" autocomplete="off">`;
        }
        return `<td class="pv-sub-td">${ctrl}</td>`;
      }).join('');
      return `<tr data-prow="${ri}">
        <td class="pv-sub-idx">${ri + 1}</td>
        ${cells}
        <td class="pv-sub-act"><button type="button" class="icon-btn sm danger" data-action="preview-del-row" data-key="${esc(f.key)}" data-row="${ri}" title="删除第 ${ri + 1} 行"${st.disabled ? ' disabled' : ''}>${icon('x', 14)}</button></td>
      </tr>`;
    }).join('');
  }

  return `<div class="pv-field pv-sub-field w-full${st.visible ? '' : ' is-hidden'}${st.disabled ? ' is-disabled' : ''}" data-pfield="${esc(f.key)}" data-ptype="subtable">
    <div class="pv-label-row">
      <span class="pv-label">${icon('table', 15)} ${esc(f.label)}<em class="pv-req${st.required ? '' : ' is-hidden'}" data-preq="${esc(f.key)}">*</em></span>
      <span class="pv-badges">${computedCols.length ? pvBadgeFx() : ''}<span class="pv-badge pv-badge-lock${st.disabled ? '' : ' is-hidden'}" data-pdis-badge="${esc(f.key)}">${icon('power', 11)} 已禁用</span><span class="pv-sub-rows-tag">${icon('table', 11)} 动态行子表</span></span>
    </div>
    ${f.description ? `<div class="pv-help">${icon('info', 12)}<span>${esc(f.description)}</span></div>` : ''}
    <div class="pv-sub-shell">
      <div class="pv-sub-scroll">
        <table class="pv-sub-table">
          <thead><tr><th class="pv-sub-idx">#</th>${headHtml}<th class="pv-sub-act"></th></tr></thead>
          <tbody>${bodyHtml}</tbody>
        </table>
      </div>
      <div class="pv-sub-foot" data-psub-summary="${esc(f.key)}">${subtableSummaryHtml(f, er)}</div>
    </div>
    <div class="pv-sub-actions">
      <button type="button" class="btn btn-dashed btn-sm pv-addrow" data-action="preview-add-row" data-key="${esc(f.key)}"${st.disabled ? ' disabled' : ''}>${icon('plus', 14)} 添加一行明细</button>
      <span class="pv-sub-actions-hint">${icon('info', 12)} 行公式列自动计算并锁定只读，合计随明细实时汇总</span>
    </div>
    <div class="pv-err" data-perr="${esc(f.key)}"></div>
  </div>`;
}

function subtableSummaryHtml(f, er) {
  const rows = Array.isArray(er.values[f.key]) ? er.values[f.key] : [];
  const computedCols = (f.columns || []).filter((c) => er.computed.has(`${f.key}.${c.key}`));
  const parts = computedCols.map((c) => {
    const sum = rows.reduce((acc, r) => acc + toNum(r ? r[c.key] : 0), 0);
    return `${esc(c.label)}合计 <b>${formatPvNum(sum)}</b>`;
  });
  return `<span class="pv-sub-count">${icon('table', 13)} 共 ${rows.length} 行明细</span><span class="pv-sub-sums">${parts.length ? parts.join(' · ') : '暂无自动汇总列'}</span>`;
}

function renderPreviewField(f, er) {
  if (f.type === 'section') {
    return `<div class="pv-section">
      <div class="pv-section-bar"><span class="pv-section-ico">${icon('section', 15)}</span><b>${esc(f.label)}</b></div>
      ${f.description ? `<p>${esc(f.description)}</p>` : ''}
    </div>`;
  }
  if (f.type === 'subtable') return renderPreviewSubtable(f, er);

  const st = er.states[f.key] || { visible: true, required: !!f.required, disabled: false };
  const computed = er.computed.has(f.key);
  const value = er.values[f.key];
  const width = f.width === 50 ? 50 : 100;
  const formulaExpr = er.formulaMap[f.key];
  const badges = [];
  if (computed) badges.push(`<span class="pv-badge pv-badge-fx" title="公式：${esc(formulaExpr || '')}">${icon('zap', 11)} 自动计算</span>`);
  return `<div class="pv-field w-${width}${st.visible ? '' : ' is-hidden'}${st.disabled ? ' is-disabled' : ''}${computed ? ' is-computed' : ''}" data-pfield="${esc(f.key)}" data-ptype="${f.type}"${computed ? ` title="公式：${esc(formulaExpr || '')}"` : ''}>
    <div class="pv-label-row">
      <label class="pv-label" for="pv_${esc(f.key)}">${esc(f.label)}<em class="pv-req${st.required && !computed ? '' : ' is-hidden'}" data-preq="${esc(f.key)}">*</em></label>
      <span class="pv-badges">${badges.join('')}<span class="pv-badge pv-badge-lock${st.disabled ? '' : ' is-hidden'}" data-pdis-badge="${esc(f.key)}">${icon('power', 11)} 已禁用</span></span>
    </div>
    ${renderPreviewControl(f, value, st, computed)}
    ${f.help ? `<div class="pv-help">${icon('info', 12)}<span>${esc(f.help)}</span></div>` : ''}
    <div class="pv-err" data-perr="${esc(f.key)}"></div>
  </div>`;
}

function renderPreviewLivebarHtml(er) {
  const stats = collectPreviewStats(er);
  return `<div class="preview-livebar" id="previewLivebar">
    <div class="plb-left">
      <div class="plb-progress" role="progressbar" aria-label="填写进度"><div class="plb-progress-fill" data-plive-progress style="width:${stats.pct}%"></div></div>
      <span class="plb-text">已填写 <b data-plive-filled>${stats.scalarFilled}/${stats.scalarVisible}</b> 个可见字段</span>
    </div>
    <div class="plb-right">
      <span class="plb-item">${icon('checkCircle', 13)} 必填项 <b data-plive-required>${stats.requiredCount}</b></span>
      <span class="plb-item">${icon('table', 13)} 明细行 <b data-plive-rows>${stats.subRows}</b></span>
      <span class="plb-item plb-err${stats.errs === 0 ? ' is-ok' : ''}" data-plive-errors>${stats.errs ? `${icon('alert', 13)}<span>还有 ${stats.errs} 项待完善</span>` : `${icon('checkCircle', 13)}<span>校验通过</span>`}</span>
    </div>
  </div>`;
}

function renderPreviewToolbarHtml(er) {
  const stats = collectPreviewStats(er);
  const enabledTotal = (state.schema.rules || []).filter((r) => r.enabled !== false).length;
  return `<div class="preview-toolbar">
    <div class="preview-tb-left">
      <span class="preview-tb-badge">${icon('eye', 14)}<span>填写预览态</span></span>
      <span class="tb-chip">${icon('zap', 13)} 生效规则 <b data-plive-active>${er.activeRules.length} / ${enabledTotal}</b></span>
      <span class="tb-chip ${stats.errs === 0 ? 'tb-chip-ok' : 'tb-chip-warn'}" data-plive-status>${stats.errs ? `${icon('alert', 13)}<span>待完善 ${stats.errs} 项</span>` : `${icon('checkCircle', 13)}<span>校验通过</span>`}</span>
    </div>
    <div class="preview-tb-right">
      <button type="button" class="btn btn-ghost btn-sm" data-action="preview-reset">${icon('reset', 14)} 重置填写</button>
      <button type="button" class="btn btn-outline btn-sm" data-action="set-view" data-view="design">${icon('layout', 14)} 返回设计</button>
    </div>
  </div>`;
}

function renderPreviewView(resetScroll = false) {
  const pane = $('#previewPane');
  if (!pane) return;
  ensurePreviewFresh();
  const er = state.preview.evalResult;
  const schema = state.schema;
  const stats = collectPreviewStats(er);
  const prevScroll = $('#previewScroll');
  // 切换视图 / 应用 Schema / 重置 / 撤销重做时回到顶部；子表增删行等局部刷新则保留滚动位置
  const keepScroll = resetScroll ? 0 : (prevScroll ? prevScroll.scrollTop : 0);
  const hasFields = schema.fields.length > 0;
  const submitText = schema.submitText || '提交';

  pane.innerHTML = `
    ${renderPreviewToolbarHtml(er)}
    <div class="preview-scroll" id="previewScroll">
      <div class="preview-paper">
        <div class="paper-head preview-paper-head">
          <div class="paper-head-main">
            <div class="paper-eyebrow"><span class="eyebrow-dot"></span>FORM PREVIEW · 填写预览态</div>
            <h1 class="paper-title">${esc(schema.name)}</h1>
            <p class="paper-desc">${schema.description ? esc(schema.description) : '请填写以下表单内容，带 * 的字段为必填项。'}</p>
          </div>
          <div class="paper-head-meta">
            <span class="meta-chip">${icon('sections', 13)} ${stats.visibleFields} 个可见字段</span>
            <span class="meta-chip">${icon('zap', 13)} ${stats.activeRules} 条生效规则</span>
          </div>
        </div>
        ${renderPreviewLivebarHtml(er)}
        <form id="previewForm" class="preview-form" novalidate autocomplete="off">
          <div class="pv-grid" id="pvGrid">
            ${hasFields ? schema.fields.map((f) => renderPreviewField(f, er)).join('') : `<div class="preview-empty">
              <span class="preview-empty-ico">${icon('formInput', 30)}</span>
              <b>表单暂无可填写字段</b>
              <p>请返回设计态从左侧组件库添加字段，再回到预览态体验实时联动与提交校验。</p>
              <button type="button" class="btn btn-primary btn-sm" data-action="set-view" data-view="design">${icon('layout', 14)} 返回设计态</button>
            </div>`}
          </div>
          ${hasFields ? `<div class="preview-foot">
            <div class="preview-foot-hint">${icon('info', 14)}<span>带 <em>*</em> 为必填项；字段显隐、必填、禁用与公式结果随输入实时联动；点击提交将执行完整校验并生成结构化 JSON 凭证。</span></div>
            <div class="preview-foot-actions">
              <button type="button" class="btn btn-ghost" data-action="preview-reset">${icon('reset', 15)} 重置</button>
              <button type="submit" class="btn btn-primary btn-lg" id="previewSubmitBtn">${icon('checkCircle', 16)} ${esc(submitText)}</button>
            </div>
          </div>` : ''}
        </form>
        <div class="canvas-paper-foot">
          <span>${icon('sparkles', 13)} FormForge Low-Code · 填写预览态</span>
          <span>联动求值 ${er.passes} 轮收敛 · 内置安全公式解析器（不使用 eval）</span>
        </div>
      </div>
    </div>
  `;

  const scroller = $('#previewScroll');
  if (scroller) scroller.scrollTop = keepScroll;
  state.preview.prevVisible = visibleMapFromEval(er);
  if (state.preview.showErrors) applyPreviewErrorDom(); else clearPreviewErrorDom();
}

/* ---------------- 增量同步（保持输入焦点，不整页重渲染） ---------------- */

function syncPreviewDom() {
  const er = recomputePreview();
  if (state.view !== 'preview') return er;
  const pane = $('#previewPane');
  if (!pane) return er;
  const prevVisible = state.preview.prevVisible || {};
  const nextVisible = {};
  const schema = state.schema;

  for (const f of schema.fields || []) {
    if (f.type === 'section') continue;
    const key = f.key;
    const st = er.states[key] || { visible: true, required: !!f.required, disabled: false };
    nextVisible[key] = st.visible;
    const wrap = pane.querySelector(`[data-pfield="${key}"]`);
    if (!wrap) continue;
    const wasVisible = prevVisible[key] !== undefined ? prevVisible[key] : st.visible;
    wrap.classList.toggle('is-hidden', !st.visible);
    if (st.visible && !wasVisible) {
      wrap.classList.remove('pv-reveal');
      void wrap.offsetWidth;
      wrap.classList.add('pv-reveal');
      setTimeout(() => { try { wrap.classList.remove('pv-reveal'); } catch (e) { /* noop */ } }, 900);
    }
    wrap.classList.toggle('is-disabled', !!st.disabled);

    if (f.type === 'subtable') {
      const rows = Array.isArray(er.values[key]) ? er.values[key] : [];
      $$('[data-pkey]', wrap).forEach((el) => {
        el.disabled = !!st.disabled;
      });
      $$('[data-action="preview-del-row"]', wrap).forEach((b) => { b.disabled = !!st.disabled; });
      const addBtn = wrap.querySelector('[data-action="preview-add-row"]');
      if (addBtn) addBtn.disabled = !!st.disabled;
      for (let ri = 0; ri < rows.length; ri++) {
        const row = rows[ri] || {};
        for (const c of f.columns || []) {
          const cellKey = `${key}.${c.key}`;
          if (er.computed.has(cellKey)) {
            const cell = wrap.querySelector(`[data-pcell-computed="${key}:${ri}:${c.key}"]`);
            if (cell) {
              const v = row[c.key];
              cell.textContent = v === '' || v === null || v === undefined ? '—' : formatPvNum(v);
            }
          }
        }
      }
      const reqEl = wrap.querySelector('[data-preq]');
      if (reqEl) reqEl.classList.toggle('is-hidden', !st.required);
      const disBadge = wrap.querySelector('[data-pdis-badge]');
      if (disBadge) disBadge.classList.toggle('is-hidden', !st.disabled);
      const sumEl = wrap.querySelector('[data-psub-summary]');
      if (sumEl) sumEl.innerHTML = subtableSummaryHtml(f, er);
      continue;
    }

    const computed = er.computed.has(key);
    wrap.classList.toggle('is-computed', computed);
    const reqEl = wrap.querySelector('[data-preq]');
    if (reqEl) reqEl.classList.toggle('is-hidden', !(st.required && !computed));
    const disBadge = wrap.querySelector('[data-pdis-badge]');
    if (disBadge) disBadge.classList.toggle('is-hidden', !st.disabled);

    const controls = $$('[data-pkey]', wrap);
    controls.forEach((el) => {
      if (el.type === 'radio') {
        el.checked = String(er.values[key] ?? '') === el.value;
        el.disabled = !!st.disabled;
      } else if (el.type === 'checkbox' && f.type === 'checkbox') {
        const arr = Array.isArray(er.values[key]) ? er.values[key].map(String) : [];
        el.checked = arr.includes(String(el.dataset.pvalue));
        el.disabled = !!st.disabled;
      } else if (el.type === 'checkbox') {
        el.checked = !!er.values[key];
        el.disabled = !!st.disabled;
      } else if (computed) {
        const v = er.values[key];
        if (document.activeElement !== el) el.value = v === '' || v === null || v === undefined ? '' : String(v);
        el.disabled = true;
      } else {
        el.disabled = !!st.disabled;
      }
    });

    $$('.pv-choice', wrap).forEach((lab) => {
      const inp = lab.querySelector('input');
      lab.classList.toggle('is-on', !!(inp && inp.checked));
    });

    const switchEl = wrap.querySelector('.pv-switch');
    if (switchEl) {
      switchEl.classList.toggle('is-on', !!er.values[key]);
      switchEl.classList.toggle('is-disabled', !!st.disabled);
      const txt = wrap.querySelector('[data-pws-text]');
      if (txt) txt.textContent = er.values[key] ? (f.onText || '开启') : (f.offText || '关闭');
    }

    const rateWrap = wrap.querySelector('.pv-rate');
    if (rateWrap) {
      const max = f.maxStars || 5;
      const val = Math.max(0, Math.min(max, toNum(er.values[key])));
      $$('.pv-star-btn', rateWrap).forEach((btn, i) => {
        const on = i + 1 <= val;
        btn.classList.toggle('is-on', on);
        btn.disabled = !!st.disabled;
        btn.innerHTML = icon(on ? 'starFill' : 'star', 24);
      });
      const rv = wrap.querySelector('[data-pv-rate-val]');
      if (rv) rv.textContent = val ? `${val} / ${max}` : '未评分';
    }
  }

  state.preview.prevVisible = nextVisible;
  updatePreviewLivebar(er);
  if (state.preview.showErrors) applyPreviewErrorDom(); else clearPreviewErrorDom();
  return er;
}

function updatePreviewLivebar(er) {
  const pane = $('#previewPane');
  if (!pane) return;
  const stats = collectPreviewStats(er);
  const fill = $('[data-plive-progress]', pane);
  if (fill) fill.style.width = `${stats.pct}%`;
  const setText = (sel, text) => { const el = $(sel, pane); if (el) el.textContent = text; };
  setText('[data-plive-filled]', `${stats.scalarFilled}/${stats.scalarVisible}`);
  setText('[data-plive-required]', String(stats.requiredCount));
  setText('[data-plive-rows]', String(stats.subRows));
  const enabledTotal = (state.schema.rules || []).filter((r) => r.enabled !== false).length;
  setText('[data-plive-active]', `${er.activeRules.length} / ${enabledTotal}`);
  const errs = state.preview.errors.length;
  const errEl = $('[data-plive-errors]', pane);
  if (errEl) {
    errEl.classList.toggle('is-ok', errs === 0);
    errEl.innerHTML = errs ? `${icon('alert', 13)}<span>还有 ${errs} 项待完善</span>` : `${icon('checkCircle', 13)}<span>校验通过</span>`;
  }
  const chip = $('[data-plive-status]', pane);
  if (chip) {
    chip.classList.toggle('tb-chip-ok', errs === 0);
    chip.classList.toggle('tb-chip-warn', errs > 0);
    chip.innerHTML = errs ? `${icon('alert', 13)}<span>待完善 ${errs} 项</span>` : `${icon('checkCircle', 13)}<span>校验通过</span>`;
  }
}

/* ---------------- 校验错误标注 ---------------- */

function clearPreviewErrorDom() {
  const form = $('#previewForm');
  if (!form) return;
  $$('.pv-err', form).forEach((el) => { el.textContent = ''; el.classList.remove('is-show'); });
  $$('.pv-cell-err', form).forEach((el) => el.remove());
  $$('.is-invalid', form).forEach((el) => el.classList.remove('is-invalid'));
  $$('.pv-field.is-error', form).forEach((el) => el.classList.remove('is-error'));
}

function applyPreviewErrorDom() {
  const form = $('#previewForm');
  if (!form) return;
  clearPreviewErrorDom();
  if (!state.preview.showErrors) return;
  const escSel = (s) => (window.CSS && CSS.escape ? CSS.escape(String(s)) : String(s));
  for (const err of state.preview.errors || []) {
    const keySel = escSel(err.key);
    let target = null;
    if (err.col && err.row !== undefined) {
      target = form.querySelector(`[data-pkey="${keySel}"][data-row="${err.row}"][data-col="${escSel(err.col)}"]`);
    } else {
      target = form.querySelector(`[data-pkey="${keySel}"]`) || form.querySelector(`[data-pfield="${keySel}"]`);
    }
    if (target) {
      if (target.classList.contains('inp')) target.classList.add('is-invalid');
      const wrap = target.closest('[data-pfield]');
      if (wrap) wrap.classList.add('is-error');
    }
    if (err.col && err.row !== undefined) {
      const td = target ? target.closest('td') : null;
      if (td) {
        const div = document.createElement('div');
        div.className = 'pv-cell-err';
        div.textContent = err.message;
        td.appendChild(div);
      }
    } else {
      const box = form.querySelector(`[data-perr="${keySel}"]`);
      if (box) { box.textContent = err.message; box.classList.add('is-show'); }
    }
  }
}

/* ---------------- 提交 / 重置 ---------------- */

function focusFirstPreviewError() {
  const err = (state.preview.errors || [])[0];
  if (!err) return;
  const escSel = (s) => (window.CSS && CSS.escape ? CSS.escape(String(s)) : String(s));
  const form = $('#previewForm');
  if (!form) return;
  let target = null;
  if (err.col && err.row !== undefined) {
    target = form.querySelector(`[data-pkey="${escSel(err.key)}"][data-row="${err.row}"][data-col="${escSel(err.col)}"]`);
  }
  if (!target) target = form.querySelector(`[data-pkey="${escSel(err.key)}"]`);
  const wrap = target ? target.closest('[data-pfield]') : form.querySelector(`[data-pfield="${escSel(err.key)}"]`);
  if (wrap && typeof wrap.scrollIntoView === 'function') {
    wrap.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  if (target && !target.disabled && typeof target.focus === 'function') {
    try { target.focus({ preventScroll: true }); } catch (e) { /* noop */ }
  }
}

function submitPreviewForm() {
  const started = typeof state.preview.startedAt === 'number' ? state.preview.startedAt : performance.now();
  const er = recomputePreview();
  state.preview.showErrors = true;
  applyPreviewErrorDom();
  updatePreviewLivebar(er);
  const errs = state.preview.errors || [];
  if (errs.length) {
    focusFirstPreviewError();
    showToast(`还有 ${errs.length} 项未通过校验，请按红色提示完善后重新提交`, 'error', 3200);
    return;
  }
  const elapsed = performance.now() - started;
  const credential = buildSubmission(state.schema, er, elapsed);
  state.modal = { type: 'success', credential };
  renderModal();
  showToast('表单校验通过，已生成结构化提交凭证', 'success', 2200);
}

function resetPreviewValues() {
  state.preview.values = buildInitialValues(state.schema);
  state.preview.showErrors = false;
  state.preview.errors = [];
  state.preview.prevVisible = {};
  state.preview.startedAt = performance.now();
  state.preview.rev = state.schemaRev;
  recomputePreview();
  renderPreviewView(true);
  showToast('已重置为表单初始默认值', 'info', 2000);
}

function addPreviewRow(subKey) {
  const f = getFieldByKey(state.schema, subKey);
  if (!f || f.type !== 'subtable') return;
  const er = state.preview.evalResult;
  const st = er && er.states[subKey];
  if (st && st.disabled) return;
  const rows = state.preview.values[subKey] || (state.preview.values[subKey] = []);
  const row = {};
  for (const c of f.columns || []) row[c.key] = '';
  rows.push(row);
  recomputePreview();
  renderPreviewView();
  const sc = $('#previewScroll');
  const trs = $$(`#previewForm [data-pfield="${subKey}"] tbody tr`);
  const last = trs[trs.length - 1];
  if (last && sc) {
    const scRect = sc.getBoundingClientRect();
    const r = last.getBoundingClientRect();
    if (r.bottom > scRect.bottom - 20) sc.scrollTop += r.bottom - scRect.bottom + 40;
  }
}

function deletePreviewRow(subKey, ri) {
  const f = getFieldByKey(state.schema, subKey);
  if (!f || f.type !== 'subtable') return;
  const er = state.preview.evalResult;
  const st = er && er.states[subKey];
  if (st && st.disabled) return;
  const rows = state.preview.values[subKey];
  if (!Array.isArray(rows) || !rows[ri]) return;
  rows.splice(ri, 1);
  recomputePreview();
  renderPreviewView();
  showToast(`已删除第 ${ri + 1} 行明细`, 'info', 1600);
}