/* =====================================================================
 * GeneLab Core — 状态管理、预设切换、模板校验、双链序列轨、碱基突变菜单、
 *                突变诊断徽章、野生型 / 突变型 Diff、多肽链展示与模块调度。
 * ===================================================================== */
(function () {
  'use strict';
  const E = window.GeneEngine;
  if (!E) throw new Error('GeneEngine 未加载');
  const $ = (id) => document.getElementById(id);
  const GL = window.GeneLab = window.GeneLab || {};
  GL.modules = {};
  GL.actions = GL.actions || {};

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
  function hexToRgba(hex, alpha) {
    const h = String(hex || '#38bdf8').replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const n = parseInt(full, 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  /* ---------- 初始状态：默认选中 β-珠蛋白（含经典镰刀位点，便于直接体验 CRISPR 修复） ---------- */
  const defaultPreset = E.PRESETS.find((p) => p.id === 'beta') || E.PRESETS[0];
  const state = {
    presetId: defaultPreset.id,
    preset: defaultPreset,
    presetName: defaultPreset.name,
    referenceTemplate: defaultPreset.template,
    template: defaultPreset.template,
    event: null,
    history: [],
    selectedCol: null,
    selectedAa: null,
    selectedResiduePos: null,
    guide: '',
    guideResult: null,
    selectedHitIndex: 0,
    analysis: null,
    referenceAnalysis: null,
    diagnosis: null,
    diffs: [],
    cas9Repaired: false
  };
  GL.state = state;

  /* ---------- 模块调度 ---------- */
  GL.registerModule = function (name, mod) {
    GL.modules[name] = mod;
    try {
      if (mod && typeof mod.init === 'function') mod.init(GL);
      if (mod && typeof mod.onState === 'function') mod.onState(state, { reason: 'register' });
      if (mod && typeof mod.decorateTracks === 'function') { GL.decorateTracks(); }
    } catch (err) {
      console.error('[GeneLab] 模块 ' + name + ' 初始化失败:', err);
    }
  };
  function emitState(opts) {
    Object.keys(GL.modules).forEach((name) => {
      const mod = GL.modules[name];
      if (mod && typeof mod.onState === 'function') {
        try { mod.onState(state, opts || {}); }
        catch (err) { console.error('[GeneLab] 模块 ' + name + ' onState 失败:', err); }
      }
    });
  }
  function emitAaSelect() {
    Object.keys(GL.modules).forEach((name) => {
      const mod = GL.modules[name];
      if (mod && typeof mod.onAaSelect === 'function') {
        try { mod.onAaSelect(state); }
        catch (err) { console.error('[GeneLab] 模块 ' + name + ' onAaSelect 失败:', err); }
      }
    });
  }
  GL.decorateTracks = function () {
    document.querySelectorAll('.base-cell.grna-protospacer, .base-cell.grna-pam, .base-cell.grna-cut-after').forEach((el) => {
      el.classList.remove('grna-protospacer', 'grna-pam', 'grna-cut-after');
    });
    Object.keys(GL.modules).forEach((name) => {
      const mod = GL.modules[name];
      if (mod && typeof mod.decorateTracks === 'function') {
        try { mod.decorateTracks(state); }
        catch (err) { console.error('[GeneLab] 模块 ' + name + ' decorateTracks 失败:', err); }
      }
    });
  };

  /* ---------- Toast ---------- */
  let toastTimer = null;
  GL.toast = function (message, tone) {
    const el = $('toast');
    if (!el) return;
    el.textContent = message;
    el.className = 'toast show' + (tone ? ' tone-' + tone : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'toast' + (tone ? ' tone-' + tone : ''); }, 3000);
  };

  /* ---------- 派生数据 ---------- */
  function refreshDerived() {
    state.analysis = E.analyzeTemplate(state.template);
    state.referenceAnalysis = E.analyzeTemplate(state.referenceTemplate);
    state.diagnosis = E.diagnoseMutation(state.referenceTemplate, state.template, state.event);
    state.diffs = state.template === state.referenceTemplate ? [] : E.describeDifferences(state.referenceTemplate, state.template);
  }

  /* ---------- 历史 ---------- */
  function pushHistory() {
    state.history.push({
      template: state.template,
      event: state.event ? Object.assign({}, state.event) : null
    });
    if (state.history.length > 60) state.history.shift();
  }

  /* ---------- 顶栏状态 ---------- */
  function renderTopStats() {
    const el = $('topStats');
    if (!el) return;
    const t = state.analysis.translation;
    const d = state.diagnosis;
    const proteinText = t.hasStart ? t.aaString.length + ' aa' + (d.diff.isTruncated ? ' ↓' : d.diff.isExtended ? ' ↑' : '') : '未起始';
    el.innerHTML =
      '<div class="stat-pill"><span class="sp-k">当前样本</span><span class="sp-v">' + escapeHtml(state.presetName) + '</span></div>' +
      '<div class="stat-pill"><span class="sp-k">模板链长度</span><span class="sp-v">' + state.template.length + ' bp</span></div>' +
      '<div class="stat-pill"><span class="sp-k">多肽链长度</span><span class="sp-v">' + proteinText + '</span></div>' +
      '<div class="stat-pill status-pill tone-' + d.tone + '"><span class="sp-k">当前状态</span><span class="sp-v">' + (d.type === 'none' ? '野生型' : d.label) + '</span></div>';
  }

  /* ---------- 预设卡片 ---------- */
  function renderPresetCards() {
    const wrap = $('presetGrid');
    if (!wrap) return;
    wrap.innerHTML = E.PRESETS.map((p) => {
      const active = state.presetId === p.id;
      const len = p.template.length;
      const aaCount = p.translation.aaString.length;
      let hot = '<span class="pc-chip">B7 / B19 二硫键 Cys</span>';
      if (p.id === 'beta') hot = '<span class="pc-chip hot">镰刀位点 GAG → GUG</span>';
      else if (p.id === 'gfp') hot = '<span class="pc-chip hot">生色团 Ser65-Tyr66-Gly67</span>';
      return '<button type="button" class="preset-card' + (active ? ' active' : '') + '" role="tab" aria-selected="' + active + '" data-preset="' + p.id + '" style="--accent:' + p.accent + ';--accent-soft:' + hexToRgba(p.accent, 0.17) + '">' +
        '<div class="pc-top"><span class="pc-tag">' + escapeHtml(p.tag) + '</span><span class="pc-check">' + (active ? '✓' : '') + '</span></div>' +
        '<div class="pc-name">' + escapeHtml(p.name) + '</div>' +
        '<p class="pc-frag">' + escapeHtml(p.fragment) + '</p>' +
        '<div class="pc-meta"><span class="pc-chip">' + len + ' bp</span><span class="pc-chip">' + aaCount + ' aa</span>' + hot + '</div>' +
        '</button>';
    }).join('');
  }

  /* ---------- 模板输入区 ---------- */
  function setTemplateMessageFromValue(value) {
    const input = $('templateInput');
    const msg = $('templateMsg');
    if (!input || !msg) return;
    const v = E.validateTemplate(value);
    input.classList.remove('invalid');
    input.classList.toggle('valid', v.ok);
    if (!v.ok) {
      msg.className = 'validation-msg err';
      msg.textContent = v.error;
      return;
    }
    if (v.warnings.length) {
      msg.className = 'validation-msg warn';
      msg.textContent = '✓ 字符合法 · ' + v.warnings.join(' ');
    } else {
      msg.className = 'validation-msg ok';
      msg.textContent = '✓ 模板链合法 · ' + v.value.length + ' bp · 起始/终止密码子结构完整';
    }
  }
  function renderTemplateEditor(syncTextarea) {
    const input = $('templateInput');
    if (syncTextarea && input) input.value = state.template;
    if (syncTextarea) setTemplateMessageFromValue(state.template);
    const note = $('presetNote');
    if (!note) return;
    if (state.preset) {
      const p = state.preset;
      note.innerHTML = '<div class="note-title">' + escapeHtml(p.name) + ' · ' + escapeHtml(p.fragment) + '</div>' +
        '<div>' + escapeHtml(p.description) + '</div>' +
        '<div style="margin-top:5px;color:var(--dim);font-size:11.5px">' + escapeHtml(p.sequenceNote) + '</div>';
    } else {
      note.innerHTML = '<div class="note-title">自定义 DNA 序列</div>' +
        '<div>当前以应用时的序列作为参考野生型（' + state.referenceTemplate.length + ' bp）。点击序列轨任意碱基可制造点替换 / 插入 / 缺失；「重置野生型」可恢复此参考序列。</div>';
    }
  }
  function liveValidateTemplateInput() {
    const input = $('templateInput');
    const msg = $('templateMsg');
    if (!input || !msg) return;
    const raw = input.value;
    const v = E.validateTemplate(raw);
    const hasTyped = raw.trim().length > 0;
    input.classList.toggle('invalid', hasTyped && !v.ok);
    input.classList.toggle('valid', hasTyped && v.ok);
    if (!hasTyped) {
      msg.className = 'validation-msg';
      msg.textContent = '请输入 DNA 模板链序列（仅限 A / T / C / G）。';
      return;
    }
    if (!v.ok) {
      msg.className = 'validation-msg err';
      msg.textContent = v.error;
      return;
    }
    if (v.warnings.length) {
      msg.className = 'validation-msg warn';
      msg.textContent = '✓ 字符合法 · ' + v.warnings.join(' ');
      return;
    }
    msg.className = 'validation-msg ok';
    msg.textContent = '✓ 序列合法 · ' + v.value.length + ' bp · 按 A→U 转录得到 ' + v.value.length + ' nt mRNA';
  }

  /* ---------- 双链序列轨 ---------- */
  function buildTrackCells(seq, strand, clickable, flags) {
    let html = '';
    const t = state.analysis.translation;
    const frameStart = t.hasStart ? t.startIndex : 0;
    for (let i = 0; i < seq.length; i++) {
      const b = seq[i];
      const cls = ['base-cell', 'base-' + b];
      if (clickable) cls.push('clickable');
      if (strand === 'mrna') {
        cls.push('mrna-cell');
        if (t.hasStart && i >= t.startIndex && (i - frameStart) % 3 === 0) cls.push('codon-start');
        if (flags.startSet.has(i)) cls.push('is-start-codon', 'mrna-start');
        if (flags.stopSet.has(i)) cls.push('is-stop-codon');
      } else {
        const diffKind = flags.diffMap.get(i);
        if (diffKind === 'sub') cls.push('diff-sub');
        if (diffKind === 'ins') cls.push('diff-ins');
        if (flags.delAfter.has(i)) cls.push('diff-del-after');
      }
      if (flags.selectedCol === i) cls.push('selected');
      let detail = '第 ' + (i + 1) + ' 位 · ' + b;
      if (strand === 'template') detail += '（模板链 3′→5′）';
      else if (strand === 'coding') detail += '（编码链 5′→3′）';
      else detail += '（mRNA 第 ' + (t.hasStart && i >= t.startIndex ? Math.floor((i - t.startIndex) / 3) + 1 : '?') + ' 个密码子）';
      const title = escapeHtml(detail + (clickable ? ' · 点击编辑' : ''));
      if (clickable) {
        html += '<button type="button" class="' + cls.join(' ') + '" data-strand="' + strand + '" data-col="' + i + '" title="' + title + '" aria-label="' + title + '">' + b + '</button>';
      } else {
        html += '<div class="' + cls.join(' ') + '" data-strand="' + strand + '" data-col="' + i + '" title="' + title + '">' + b + '</div>';
      }
    }
    return html;
  }
  function renderTracks() {
    const codingTrack = $('codingTrack');
    const templateTrack = $('templateTrack');
    const mrnaTrack = $('mrnaTrack');
    const scroll = $('strandScroll');
    if (!codingTrack || !templateTrack || !mrnaTrack) return;
    const prevScroll = scroll ? scroll.scrollLeft : 0;
    const t = state.analysis.translation;
    const flags = { diffMap: new Map(), delAfter: new Set(), startSet: new Set(), stopSet: new Set(), selectedCol: state.selectedCol };
    state.diffs.forEach((d) => {
      if (d.kind === 'sub' || d.kind === 'ins') flags.diffMap.set(d.curIdx, d.kind);
      else if (d.kind === 'del') flags.delAfter.add(d.curIdx - 1);
    });
    if (t.hasStart) for (let k = 0; k < 3; k++) flags.startSet.add(t.startIndex + k);
    if (t.stop) for (let k = 0; k < 3; k++) flags.stopSet.add(t.stop.mrnaIndex + k);

    codingTrack.innerHTML = buildTrackCells(state.analysis.coding, 'coding', true, flags);
    templateTrack.innerHTML = buildTrackCells(state.template, 'template', true, flags);
    mrnaTrack.innerHTML = buildTrackCells(state.analysis.mrna, 'mrna', false, flags);
    if (scroll) scroll.scrollLeft = prevScroll;

    const hint = $('seqHint');
    if (hint) {
      const n = state.template.length;
      let h = '<b>操作提示：</b>点击编码链或模板链的任意碱基 → 弹出替换 / 其后插入 / 删除菜单（编辑统一作用于模板链对应列）。';
      if (n % 3 !== 0) h += ' <span style="color:var(--amber)">当前长度 ' + n + ' bp 不是 3 的整数倍，末尾 ' + (n % 3) + ' 个碱基无法组成完整密码子。</span>';
      if (!t.hasStart) h += ' <span style="color:#ff9bae">未检出起始密码子 AUG（模板链对应 TAC），翻译无法起始。</span>';
      else if (!t.stop) h += ' <span style="color:var(--amber)">未遇到终止密码子，多肽链延伸至序列末端（' + t.aaString.length + ' aa，未终止）。</span>';
      else h += ' 当前开放阅读框：mRNA 第 ' + (t.startIndex + 1) + ' 位 <b>AUG</b> 起始 → 第 ' + t.stop.codonNumber + ' 个密码子 <b>' + t.stop.codon + '</b> 终止，翻译 <b>' + t.aaString.length + '</b> 个氨基酸。';
      hint.innerHTML = h;
    }
  }

  /* ---------- 碱基操作浮层 ---------- */
  const popover = () => $('basePopover');
  function closePopover(silent) {
    const pop = popover();
    if (!pop) return;
    pop.hidden = true;
    state.selectedCol = null;
    if (!silent) {
      document.querySelectorAll('.base-cell.selected').forEach((el) => el.classList.remove('selected'));
    }
  }
  function highlightSelectedCol() {
    document.querySelectorAll('.base-cell.selected').forEach((el) => el.classList.remove('selected'));
    if (state.selectedCol == null) return;
    document.querySelectorAll('.base-cell.clickable[data-col="' + state.selectedCol + '"]').forEach((el) => el.classList.add('selected'));
  }
  function positionPopover(cellEl) {
    const pop = popover();
    const wrap = $('strandWrap');
    if (!pop || !wrap || !cellEl) return;
    const wrapRect = wrap.getBoundingClientRect();
    const cellRect = cellEl.getBoundingClientRect();
    const wrapW = wrap.clientWidth;
    const popW = Math.min(292, Math.max(240, wrapW - 12));
    let left = cellRect.left - wrapRect.left + cellRect.width / 2 - popW / 2;
    left = Math.max(6, Math.min(left, Math.max(6, wrapW - popW - 6)));
    let top = cellRect.bottom - wrapRect.top + 10;
    pop.style.width = popW + 'px';
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }
  function openBasePopover(col, cellEl) {
    if (col < 0 || col >= state.template.length) return;
    const pop = popover();
    if (!pop) return;
    const tBase = state.template[col];
    const cBase = state.analysis.coding[col];
    const rBase = state.analysis.mrna[col];
    const others = E.DNA_BASES.filter((b) => b !== tBase);
    const codonNo = Math.floor(col / 3) + 1;
    pop.innerHTML =
      '<div class="pop-head"><span class="pop-pos">位点 ' + (col + 1) + ' / ' + state.template.length + ' · 第 ' + codonNo + ' 个密码子</span><button type="button" class="pop-close" data-pop-close aria-label="关闭">×</button></div>' +
      '<div class="pop-bases"><span class="pb b-' + tBase + '">模板 ' + tBase + '</span><span>↔</span><span class="pb b-' + cBase + '">编码 ' + cBase + '</span><span>→</span><span class="pb b-' + rBase + '">mRNA ' + rBase + '</span></div>' +
      '<div class="pop-section-title">点替换 <b>Subst.</b> · 模板链 ' + tBase + ' → 新碱基</div>' +
      '<div class="pop-btn-row">' + others.map((b) => '<button type="button" class="pop-base-btn base-' + b + '" data-pop-action="sub" data-base="' + b + '">' + b + '</button>').join('') + '</div>' +
      '<div class="pop-section-title">在其后插入 1 碱基 <b>Insert</b></div>' +
      '<div class="pop-btn-row">' + E.DNA_BASES.map((b) => '<button type="button" class="pop-base-btn base-' + b + '" data-pop-action="insert" data-base="' + b + '">+' + b + '</button>').join('') + '</div>' +
      '<button type="button" class="pop-delete" data-pop-action="delete"' + (state.template.length <= 1 ? ' disabled' : '') + '>删除该碱基 Delete（Δ）</button>';
    pop.hidden = false;
    state.selectedCol = col;
    highlightSelectedCol();
    positionPopover(cellEl);
  }

  /* ---------- 快捷突变工具栏 ---------- */
  function renderMutationToolbar() {
    const wrap = $('mutationToolbar');
    if (!wrap) return;
    const p = state.preset;
    let html = '';
    if (p && p.quickMutations && p.quickMutations.length && state.referenceTemplate === p.template) {
      p.quickMutations.forEach((q, idx) => {
        html += '<button type="button" class="btn small quick-btn" data-quick="' + p.id + ':' + idx + '" title="' + escapeHtml(q.description) + '">⚡ ' + escapeHtml(q.label) + '</button>';
      });
    }
    html += '<button type="button" class="btn small ghost" data-action="undo"' + (state.history.length ? '' : ' disabled') + '>↶ 撤销上一步</button>';
    html += '<button type="button" class="btn small ghost" data-action="reset"' + (state.template === state.referenceTemplate ? ' disabled' : '') + '>重置野生型</button>';
    html += '<span class="toolbar-info"><b>Diff 标记：</b>红框 = 点替换 / 插入（+）· Δ = 缺失 · 每次编辑后三幕动画、折叠构象与 CRISPR 靶点自动重算。</span>';
    wrap.innerHTML = html;
  }

  /* ---------- 突变诊断 ---------- */
  function renderDiagnosis() {
    const d = state.diagnosis;
    const badge = $('mutationBadge');
    if (!badge) return;
    badge.className = 'mutation-badge tone-' + d.tone;
    badge.dataset.icon = d.meta.icon;
    const isNone = d.type === 'none';
    const metaLine = isNone ? '参考野生型 · ' + state.referenceTemplate.length + ' bp' : (d.notation || (state.referenceTemplate.length + ' bp → ' + state.template.length + ' bp'));
    badge.innerHTML =
      '<div class="badge-top"><div class="badge-icon">' + d.meta.icon + '</div><div class="badge-en">' + d.en + '</div></div>' +
      '<div class="badge-label">' + d.label + '</div>' +
      '<div class="badge-tagline">' + d.tagline + '</div>' +
      '<div class="badge-meta">' + escapeHtml(metaLine) + '</div>';

    const title = $('diagTitle');
    const detail = $('diagDetail');
    if (title) title.textContent = isNone ? '野生型序列 · 蛋白质正常表达' : d.label + ' · ' + d.en;
    if (detail) {
      detail.textContent = isNone
        ? '当前序列与参考野生型完全一致，转录与翻译产物正常（' + state.analysis.translation.aaString.length + ' aa）。点击上方双链序列轨中的任意碱基开始制造突变，或使用快捷突变按钮。'
        : d.detail;
    }

    const codonBox = $('codonEffect');
    if (codonBox) {
      let pill = '';
      const ce = d.codonEffect;
      if (ce) {
        pill += '<span class="effect-pill"><span class="k">密码子 ' + ce.codonNumber + '</span>' + ce.refCodon + ' <span class="arrow">→</span> <span class="mut">' + ce.mutCodon + '</span></span>';
        const mutAaText = ce.mutAbbr === 'Stop' ? 'Stop 终止' : ce.mutAbbr + '(' + ce.mutAa + ')';
        pill += '<span class="effect-pill"><span class="k">氨基酸</span>' + ce.refAbbr + '(' + ce.refAa + ') <span class="arrow">→</span> <span class="mut">' + mutAaText + '</span></span>';
        if (d.type === 'synonymous') pill += '<span class="effect-pill good"><span class="k">结果</span><span class="mut">蛋白不变</span></span>';
      } else if (d.type === 'frameshift') {
        pill += '<span class="effect-pill"><span class="k">机制</span>非 3 倍数插入/缺失 → 阅读框移位</span>';
        pill += '<span class="effect-pill"><span class="k">下游差异</span><span class="mut">' + d.diff.changedCount + ' 个位点</span></span>';
        if (d.mutTranslation.stop) pill += '<span class="effect-pill"><span class="k">新终止</span>密码子 ' + d.mutTranslation.stop.codonNumber + ' · ' + d.mutTranslation.stop.codon + '</span>';
      } else if (d.type === 'nonsense') {
        pill += '<span class="effect-pill"><span class="k">截断</span>' + d.refTranslation.aaString.length + ' aa <span class="arrow">→</span> <span class="mut">' + d.mutTranslation.aaString.length + ' aa</span></span>';
      } else if (d.type === 'readthrough') {
        pill += '<span class="effect-pill"><span class="k">延长</span>' + d.refTranslation.aaString.length + ' aa <span class="arrow">→</span> <span class="mut">' + d.mutTranslation.aaString.length + ' aa</span></span>';
      } else if (d.type === 'inframe_indel') {
        pill += '<span class="effect-pill"><span class="k">长度变化</span>' + (d.delta > 0 ? '+' : '') + d.delta + ' nt · 阅读框保持</span>';
      } else if (d.type === 'start_lost') {
        pill += '<span class="effect-pill"><span class="k">起始密码子</span>AUG <span class="arrow">→</span> <span class="mut">丢失</span></span>';
      }
      codonBox.innerHTML = pill;
    }

    const statWild = $('statWildLen');
    const statMut = $('statMutLen');
    const statChanged = $('statChanged');
    const statType = $('statType');
    const refT = state.referenceAnalysis.translation;
    const mutT = state.analysis.translation;
    if (statWild) statWild.textContent = refT.hasStart ? refT.aaString.length + ' aa' : '未起始';
    if (statMut) statMut.textContent = mutT.hasStart ? mutT.aaString.length + ' aa' : '未起始';
    if (statChanged) statChanged.textContent = d.diff.changedCount + ' 个';
    if (statType) statType.textContent = isNone ? '野生型' : d.label;
    if (statType && statType.parentElement) statType.parentElement.className = 'stat-card tone-' + d.tone;
    if (statMut && statMut.parentElement) statMut.parentElement.className = 'stat-card' + (d.tone === 'danger' ? ' tone-danger' : d.tone === 'warn' ? ' tone-warn' : '');
  }

  /* ---------- Diff 对照 ---------- */
  function renderDiff() {
    const container = $('diffContainer');
    if (!container) return;
    const d = state.diagnosis.diff;
    const refRes = state.referenceAnalysis.translation.residues;
    const mutRes = state.analysis.translation.residues;
    const max = Math.max(d.wildLen, d.mutLen);
    if (max === 0) {
      container.innerHTML = '<div class="diff-empty-msg">当前序列未检出起始密码子 AUG（模板链对应 TAC），无法生成多肽链用于对比。请检查模板链起始区。</div>';
      return;
    }
    function rowCells(side) {
      let html = '';
      for (let i = 0; i < max; i++) {
        const res = side === 'wild' ? refRes[i] : mutRes[i];
        const cell = d.cells[i] || { changed: false };
        const missing = !res;
        const changed = !!cell.changed;
        const prop = res ? (E.PROP_META[res.prop] || E.PROP_META.stop) : null;
        const style = res ? '--aa-color:' + prop.color + ';--aa-soft:' + prop.soft + ';--aa-border:' + prop.border + ';' : '';
        let cls = 'diff-cell';
        if (changed) cls += ' changed';
        if (missing) cls += ' missing';
        if (changed && side === 'mut' && !missing && i >= d.wildLen) cls += ' extra';
        const letter = res ? res.aa : '—';
        const abbr = res ? res.abbr : (side === 'wild' ? '未编码' : '缺失');
        const codon = res ? res.codon : '—';
        const title = res
          ? '第 ' + (i + 1) + ' 位 · ' + res.abbr + ' ' + res.cn + ' (' + res.en + ') · 密码子 ' + res.codon + ' · ' + prop.label
          : '第 ' + (i + 1) + ' 位 · ' + (side === 'wild' ? '野生型无此位点（突变型延长）' : '突变型缺失该位点');
        let tag = '';
        let tagColor = 'var(--dim)';
        if (changed && side === 'mut') {
          tag = missing ? '缺失' : (i >= d.wildLen ? '新增' : '改变');
          tagColor = '#ff9bae';
        } else if (changed && side === 'wild') {
          tag = missing ? (d.mutLen > d.wildLen ? '延长' : '截断') : '对照';
          tagColor = missing ? '#ff9bae' : 'var(--dim)';
        } else {
          tag = '&nbsp;';
        }
        html += '<div class="' + cls + '" style="' + style + '" title="' + escapeHtml(title) + '">' +
          '<span class="pos">' + (i + 1) + '</span>' +
          '<span class="aa">' + letter + '</span>' +
          '<span class="abbr">' + abbr + '</span>' +
          '<span class="cell-tag" style="color:' + tagColor + '">' + tag + '</span>' +
          '</div>';
      }
      return html;
    }
    container.innerHTML =
      '<div class="diff-row"><div class="diff-row-label">野生型 WT<small>' + d.wildLen + ' aa · 参考序列</small></div><div class="diff-cells">' + rowCells('wild') + '</div></div>' +
      '<div class="diff-row"><div class="diff-row-label mut">突变型 MUT<small>' + d.mutLen + ' aa · 当前序列</small></div><div class="diff-cells">' + rowCells('mut') + '</div></div>';
  }

  /* ---------- 多肽链卡片 ---------- */
  function renderResidues() {
    const strip = $('residueStrip');
    const tagEl = $('proteinCountTag');
    if (!strip) return;
    const t = state.analysis.translation;
    const d = state.diagnosis.diff;
    if (tagEl) {
      tagEl.textContent = t.hasStart
        ? t.aaString.length + ' aa' + (d.isTruncated ? ' · 截断' : d.isExtended ? ' · 延长' : '')
        : '未起始';
    }
    if (!t.hasStart) {
      strip.innerHTML = '<div class="res-empty">未检测到起始密码子 AUG（模板链对应 TAC），核糖体无法起始翻译。请在上方模板链中保留或加入 ATG 对应的模板序列 TAC。</div>';
      return;
    }
    if (!t.residues.length) {
      strip.innerHTML = '<div class="res-empty">起始密码子后立即遇到终止密码子，未产生氨基酸。</div>';
      return;
    }
    strip.innerHTML = t.residues.map((r) => {
      const pm = E.PROP_META[r.prop];
      const sel = state.selectedResiduePos === r.pos ? ' selected' : '';
      const start = r.isStart ? ' is-start' : '';
      const title = '第 ' + r.pos + ' 位 · ' + r.abbr + ' ' + r.cn + ' (' + r.en + ') · 密码子 ' + r.codon + ' · ' + pm.label;
      return '<button type="button" class="res-chip' + sel + start + '" data-aa="' + r.aa + '" data-pos="' + r.pos + '" style="--prop-color:' + pm.color + ';--prop-soft:' + pm.soft + ';--prop-border:' + pm.border + '" title="' + escapeHtml(title) + '">' +
        '<span class="res-pos">' + r.pos + '</span>' +
        '<span class="res-bead">' + r.aa + '</span>' +
        '<span class="res-meta"><span class="name">' + r.abbr + ' · ' + r.cn + '</span><span class="sub">' + r.codon + ' · ' + pm.short + '</span></span>' +
        '</button>';
    }).join('');
  }

  function renderResidueDetail() {
    const el = $('residueDetail');
    if (!el) return;
    if (!state.selectedAa) {
      el.innerHTML = '点击任意氨基酸卡片、第三幕折叠链珠子，或 64 格密码子盘中的任意密码子 → 高亮该氨基酸的全部同义密码子，并查看完整属性（中英文名 / 三字母缩写 / 极性 / 电荷）。';
      return;
    }
    const aa = state.selectedAa;
    if (aa === '*') {
      const stopCodons = E.CODON_TABLE.filter((c) => c.isStop).map((c) => c.codon);
      el.innerHTML = '<strong>终止密码子 Stop</strong>（不编码氨基酸）' +
        '<br><span class="detail-chip">同义密码子 <b>' + stopCodons.length + ' 个</b></span>' +
        '<span class="detail-chip">列表 <span class="syn-list">' + stopCodons.join(' ') + '</span></span>' +
        '<br>UAA / UAG / UGA 任一出现即招募释放因子，使核糖体解离并释放多肽链。';
      return;
    }
    const def = E.AA_DEFS[aa];
    if (!def) return;
    const pm = E.PROP_META[def.prop];
    const codons = E.CODON_TABLE.filter((c) => c.aa === aa).map((c) => c.codon);
    const t = state.analysis.translation;
    const pos = state.selectedResiduePos != null ? state.selectedResiduePos : null;
    const res = pos ? t.residues[pos - 1] : null;
    const chargeText = def.charge > 0 ? '+1 正电荷（生理 pH 下碱性）' : def.charge < 0 ? '−1 负电荷（生理 pH 下酸性）' : '0（不带电）';
    el.innerHTML = '<strong>' + def.cn + ' ' + def.en + '</strong>（' + def.abbr + ' / 单字母 ' + def.aa + '）' +
      (res ? ' · 当前蛋白第 <b>' + res.pos + '</b> 位 · 密码子 <span class="syn-list">' + res.codon + '</span>' : (t.hasStart ? ' · 当前蛋白中未出现该氨基酸' : ' · 当前无翻译产物')) +
      '<br><span class="detail-chip" style="--prop-color:' + pm.color + ';--prop-soft:' + pm.soft + ';--prop-border:' + pm.border + '"><i class="prop-dot" style="background:' + pm.color + '"></i><b>' + pm.label + '</b></span>' +
      '<span class="detail-chip">电荷：<b>' + chargeText + '</b></span>' +
      '<span class="detail-chip">同义密码子 <b>' + codons.length + ' 个</b>：<span class="syn-list">' + codons.join(' ') + '</span></span>';
  }

  function updateResidueSelectionUI() {
    document.querySelectorAll('.res-chip').forEach((el) => {
      const isSel = el.dataset.aa === state.selectedAa && (state.selectedResiduePos == null || Number(el.dataset.pos) === state.selectedResiduePos);
      el.classList.toggle('selected', isSel);
    });
    renderResidueDetail();
  }

  /* ---------- AA 选择（核心 + 模块联动） ---------- */
  GL.selectAa = function (aa, pos, source) {
    if (!aa) return;
    state.selectedAa = aa;
    if (pos != null && !isNaN(Number(pos))) {
      state.selectedResiduePos = Number(pos);
    } else if (aa === '*') {
      state.selectedResiduePos = null;
    } else {
      const first = state.analysis.translation.residues.find((r) => r.aa === aa);
      state.selectedResiduePos = first ? first.pos : null;
    }
    updateResidueSelectionUI();
    emitAaSelect();
    return { aa: state.selectedAa, pos: state.selectedResiduePos };
  };

  /* ---------- 全量刷新 ---------- */
  function renderAll(opts) {
    opts = opts || {};
    renderTopStats();
    renderPresetCards();
    renderTemplateEditor(!!opts.syncTextarea);
    renderTracks();
    renderMutationToolbar();
    renderDiagnosis();
    renderDiff();
    renderResidues();
    renderResidueDetail();
    emitState(opts);
    GL.decorateTracks();
  }
  function refreshAll(opts) {
    refreshDerived();
    renderAll(opts || {});
  }

  /* ---------- 动作：加载预设 / 应用自定义 / 重置 / 撤销 ---------- */
  function clearTransient() {
    closePopover(true);
    state.selectedCol = null;
    state.selectedAa = null;
    state.selectedResiduePos = null;
    state.cas9Repaired = false;
  }
  function loadPreset(id) {
    const preset = E.PRESETS.find((p) => p.id === id);
    if (!preset) return false;
    state.presetId = preset.id;
    state.preset = preset;
    state.presetName = preset.name;
    state.referenceTemplate = preset.template;
    state.template = preset.template;
    state.event = null;
    state.history = [];
    state.guide = '';
    state.guideResult = null;
    state.selectedHitIndex = 0;
    clearTransient();
    refreshAll({ syncTextarea: true, reason: 'preset' });
    return true;
  }
  function applyCustomTemplate(raw) {
    const v = E.validateTemplate(raw);
    const input = $('templateInput');
    if (!v.ok) {
      if (input) { input.classList.add('invalid'); input.classList.remove('valid'); }
      const msg = $('templateMsg');
      if (msg) { msg.className = 'validation-msg err'; msg.textContent = v.error; }
      GL.toast(v.error, 'err');
      return false;
    }
    const match = E.PRESETS.find((p) => p.template === v.value);
    if (match) {
      loadPreset(match.id);
      return true;
    }
    state.presetId = 'custom';
    state.preset = null;
    state.presetName = '自定义序列';
    state.referenceTemplate = v.value;
    state.template = v.value;
    state.event = null;
    state.history = [];
    state.guide = '';
    state.guideResult = null;
    state.selectedHitIndex = 0;
    clearTransient();
    refreshAll({ syncTextarea: true, reason: 'preset' });
    return true;
  }
  function resetWild() {
    if (state.template === state.referenceTemplate) {
      GL.toast('当前已是参考野生型序列。', 'ok');
      return false;
    }
    pushHistory();
    state.template = state.referenceTemplate;
    state.event = null;
    state.cas9Repaired = false;
    clearTransient();
    refreshAll({ syncTextarea: true, reason: 'reset' });
    GL.toast('已恢复参考野生型序列。', 'ok');
    return true;
  }
  function undo() {
    if (!state.history.length) {
      GL.toast('没有可撤销的编辑。', 'warn');
      return false;
    }
    const snap = state.history.pop();
    state.template = snap.template;
    state.event = snap.event || null;
    state.cas9Repaired = false;
    clearTransient();
    refreshAll({ syncTextarea: true, reason: 'undo' });
    return true;
  }

  /* ---------- 动作：碱基突变 ---------- */
  function applyBaseAction(col, action, base) {
    try {
      let res = null;
      if (action === 'sub') res = E.applySubstitution(state.template, col, base);
      else if (action === 'insert') res = E.applyInsertion(state.template, col + 1, base);
      else if (action === 'delete') res = E.applyDeletion(state.template, col);
      else throw new Error('未知碱基操作：' + action);
      pushHistory();
      state.template = res.template;
      state.event = res.event;
      state.cas9Repaired = false;
      state.selectedAa = null;
      state.selectedResiduePos = null;
      closePopover(true);
      state.selectedCol = action === 'insert' ? col + 1 : (action === 'delete' ? Math.min(col, state.template.length - 1) : col);
      refreshAll({ syncTextarea: true, reason: 'mutation' });
      const actName = action === 'sub' ? '点替换' : action === 'insert' ? '插入 1 碱基' : '缺失 1 碱基';
      GL.toast('已应用' + actName + ' · ' + state.diagnosis.label + '：' + state.diagnosis.tagline, state.diagnosis.tone === 'danger' ? 'warn' : 'ok');
      return { template: state.template, event: state.event, diagnosis: state.diagnosis };
    } catch (err) {
      GL.toast(err.message || String(err), 'err');
      return null;
    }
  }
  function applyQuickMutation(quick) {
    if (!quick) return null;
    try {
      const ref = state.referenceTemplate;
      let res = null;
      if (quick.type === 'sub') res = E.applySubstitution(ref, quick.pos, quick.newBase);
      else if (quick.type === 'insert') res = E.applyInsertion(ref, quick.pos, quick.newBase);
      else if (quick.type === 'delete') res = E.applyDeletion(ref, quick.pos);
      if (!res) throw new Error('该快捷突变暂不支持');
      pushHistory();
      state.template = res.template;
      state.event = res.event;
      state.cas9Repaired = false;
      state.selectedAa = null;
      state.selectedResiduePos = null;
      closePopover(true);
      state.selectedCol = quick.pos;
      refreshAll({ syncTextarea: true, reason: 'mutation' });
      GL.toast('已模拟 ' + quick.shortLabel + ' · ' + state.diagnosis.label + '：' + state.diagnosis.tagline, 'warn');
      return { template: state.template, event: state.event, diagnosis: state.diagnosis };
    } catch (err) {
      GL.toast(err.message || String(err), 'err');
      return null;
    }
  }
  function applyQuickMutationById(presetId, idx) {
    const preset = E.PRESETS.find((p) => p.id === presetId);
    if (!preset || !preset.quickMutations || !preset.quickMutations[idx]) return null;
    return applyQuickMutation(preset.quickMutations[idx]);
  }

  /* ---------- 供模块调用的外部替换（HDR 修复） ---------- */
  GL.applyExternalTemplate = function (newTemplate, opts) {
    opts = opts || {};
    const v = E.validateTemplate(newTemplate);
    if (!v.ok) throw new Error('外部模板非法：' + v.error);
    if (opts.pushHistory !== false) pushHistory();
    closePopover(true);
    state.template = v.value;
    state.event = opts.event || null;
    state.selectedCol = null;
    state.cas9Repaired = !!opts.cas9Repaired;
    if (opts.clearSelection !== false) { state.selectedAa = null; state.selectedResiduePos = null; }
    refreshAll({ syncTextarea: true, reason: opts.reason || 'hdr' });
    return true;
  };

  /* ---------- 事件绑定 ---------- */
  function bindEvents() {
    const presetGrid = $('presetGrid');
    if (presetGrid) {
      presetGrid.addEventListener('click', (ev) => {
        const card = ev.target.closest('[data-preset]');
        if (!card) return;
        loadPreset(card.dataset.preset);
      });
    }
    const input = $('templateInput');
    if (input) {
      input.addEventListener('input', liveValidateTemplateInput);
      input.addEventListener('keydown', (ev) => {
        if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
          ev.preventDefault();
          applyCustomTemplate(input.value);
        }
      });
    }
    const applyBtn = $('applyTemplateBtn');
    if (applyBtn) applyBtn.addEventListener('click', () => applyCustomTemplate(input ? input.value : ''));
    const resetBtn = $('resetTemplateBtn');
    if (resetBtn) resetBtn.addEventListener('click', resetWild);

    const scroll = $('strandScroll');
    if (scroll) {
      scroll.addEventListener('click', (ev) => {
        const cell = ev.target.closest('.base-cell.clickable');
        if (!cell) return;
        ev.stopPropagation();
        const col = Number(cell.dataset.col);
        openBasePopover(col, cell);
      });
      scroll.addEventListener('scroll', () => {
        if (state.selectedCol != null) closePopover();
      }, { passive: true });
    }
    const pop = $('basePopover');
    if (pop) {
      pop.addEventListener('click', (ev) => {
        const closeBtn = ev.target.closest('[data-pop-close]');
        if (closeBtn) { closePopover(); return; }
        const actBtn = ev.target.closest('[data-pop-action]');
        if (!actBtn || state.selectedCol == null) return;
        const action = actBtn.dataset.popAction;
        const base = actBtn.dataset.base || null;
        applyBaseAction(state.selectedCol, action, base);
      });
    }
    document.addEventListener('click', (ev) => {
      if (state.selectedCol == null) return;
      const popEl = popover();
      if (popEl && !popEl.hidden && popEl.contains(ev.target)) return;
      if (ev.target.closest && ev.target.closest('.base-cell.clickable')) return;
      closePopover();
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && state.selectedCol != null) closePopover();
    });

    const toolbar = $('mutationToolbar');
    if (toolbar) {
      toolbar.addEventListener('click', (ev) => {
        const quickBtn = ev.target.closest('[data-quick]');
        if (quickBtn) {
          const parts = quickBtn.dataset.quick.split(':');
          applyQuickMutationById(parts[0], Number(parts[1]));
          return;
        }
        const actBtn = ev.target.closest('[data-action]');
        if (!actBtn) return;
        if (actBtn.dataset.action === 'undo') undo();
        else if (actBtn.dataset.action === 'reset') resetWild();
      });
    }

    const strip = $('residueStrip');
    if (strip) {
      strip.addEventListener('click', (ev) => {
        const chip = ev.target.closest('.res-chip');
        if (!chip) return;
        GL.selectAa(chip.dataset.aa, Number(chip.dataset.pos), 'strip');
      });
    }

    window.addEventListener('resize', () => { if (state.selectedCol != null) closePopover(); });
  }

  /* ---------- 导出动作 ---------- */
  GL.actions = {
    loadPreset: loadPreset,
    applyCustomTemplate: applyCustomTemplate,
    resetWild: resetWild,
    undo: undo,
    applyBaseAction: applyBaseAction,
    applyQuickMutation: applyQuickMutation,
    applyQuickMutationById: applyQuickMutationById,
    openBasePopover: openBasePopover,
    closePopover: closePopover,
    selectAa: GL.selectAa,
    refreshAll: refreshAll
  };
  GL.escapeHtml = escapeHtml;
  GL.hexToRgba = hexToRgba;
  GL.$ = $;

  /* ---------- 启动 ---------- */
  bindEvents();
  refreshDerived();
  renderAll({ syncTextarea: true, reason: 'init' });
  GL.ready = true;
})();