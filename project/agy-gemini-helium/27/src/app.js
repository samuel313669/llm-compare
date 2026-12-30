/**
 * Transformer Self-Attention Interactive Lab — App Shell & Bidirectional State Controller
 * Wires presets, custom tokenization, multi-head switching, causal mask, temperature slider,
 * 1A <-> 1B contrast diff, hover/lock synchronization across Arcs/Heatmap/Sandbox, and 6-step pipeline.
 */
(function () {
  'use strict';

  const E = window.AttentionEngine;
  const Arcs = window.AttentionArcs;
  const Panels = window.AttentionPanels;

  if (!E || !Arcs || !Panels) {
    throw new Error('AttentionEngine, AttentionArcs, and AttentionPanels must be loaded before app.js');
  }

  // Safely read persisted theme preference
  function readSavedTheme() {
    try {
      const saved = window.localStorage.getItem('attn-lab-theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (_) {
      // Ignore storage errors inside restricted file:// contexts
    }
    return 'light';
  }

  function saveTheme(theme) {
    try {
      window.localStorage.setItem('attn-lab-theme', theme);
    } catch (_) {
      // Ignore
    }
  }

  const initialSentence = E.getPresetById('en-1a');

  const state = {
    sentence: initialSentence,
    activeHead: 0,           // 'all' | 0 | 1 | 2 | 3
    sandboxHead: 0,          // used for exact vector breakdown when activeHead === 'all'
    queryIndex: initialSentence.focusIndex,
    keyIndex: 1,             // "animal" in 1A
    hoverQuery: null,
    hoverKey: null,
    locked: true,
    causal: false,
    useScaling: true,
    temperature: 1.0,
    showDelta: false,
    activeStep: 4,           // highlight dot-product scaling step by default
    theme: readSavedTheme()
  };

  // DOM handles
  const els = {
    html: document.documentElement,
    labRoot: document.getElementById('lab-root'),
    themeToggle: document.getElementById('theme-toggle'),
    themeIcon: document.getElementById('theme-icon'),
    themeLabel: document.getElementById('theme-label'),
    presetGroup: document.getElementById('preset-group'),
    contrastBtn: document.getElementById('contrast-btn'),
    contrastLabel: document.getElementById('contrast-label'),
    customForm: document.getElementById('custom-form'),
    customInput: document.getElementById('custom-input'),
    sentenceNote: document.getElementById('sentence-note'),
    headTabs: document.getElementById('head-tabs'),
    causalToggle: document.getElementById('causal-toggle'),
    causalState: document.getElementById('causal-state'),
    scaleToggle: document.getElementById('scale-toggle'),
    scaleState: document.getElementById('scale-state'),
    tempSlider: document.getElementById('temp-slider'),
    tempVal: document.getElementById('temp-val'),
    tempEff: document.getElementById('temp-eff'),
    tempChips: Array.from(document.querySelectorAll('.temp-chip')),
    arcsModeBadge: document.getElementById('arcs-mode-badge'),
    hmDimBadge: document.getElementById('hm-dim-badge'),
    pipeStepBadge: document.getElementById('pipe-step-badge'),
    arcsRoot: document.getElementById('arcs-root'),
    headThumbsRoot: document.getElementById('head-thumbs-root'),
    heatmapRoot: document.getElementById('heatmap-root'),
    pipelineRoot: document.getElementById('pipeline-root'),
    sandboxRoot: document.getElementById('sandbox-root')
  };

  const STEP_NAMES = {
    1: 'Step 1 分词与 ID',
    2: 'Step 2 词嵌入 + 位置编码',
    3: 'Step 3 生成 Q / K / V',
    4: 'Step 4 点积与缩放',
    5: 'Step 5 Softmax 归一化',
    6: 'Step 6 加权求和输出'
  };

  function clampIdx(idx, len) {
    if (len <= 0) return 0;
    const n = Number(idx);
    if (!Number.isInteger(n)) return 0;
    return Math.max(0, Math.min(len - 1, n));
  }

  function pickBestKey(data, headIdx, queryIdx, causal) {
    const row = headIdx === 'all' ? data.avgWeights[queryIdx] : data.heads[headIdx].weights[queryIdx];
    let bestJ = 0;
    let bestW = -1;
    for (let j = 0; j < row.length; j++) {
      if (causal && j > queryIdx) continue;
      if (row[j] > bestW) {
        bestW = row[j];
        bestJ = j;
      }
    }
    return bestJ;
  }

  function computeActiveData() {
    return E.computeAllHeads(state.sentence, {
      temperature: state.temperature,
      causal: state.causal,
      useScaling: state.useScaling
    });
  }

  function computeActivePairInfo(data) {
    if (!state.showDelta || !state.sentence.pairId) {
      return { pairDelta: null, pairLabel: null };
    }
    const partner = E.getPresetById(state.sentence.pairId);
    if (!partner || partner.tokens.length !== state.sentence.tokens.length) {
      return { pairDelta: null, pairLabel: null };
    }
    const q = clampIdx(state.hoverQuery !== null ? state.hoverQuery : state.queryIndex, data.sentence.tokens.length);
    const delta = E.computePairDelta(state.sentence, partner, state.activeHead, q, {
      temperature: state.temperature,
      causal: state.causal,
      useScaling: state.useScaling
    });
    const pairLabel = `${state.sentence.group} − ${partner.group}`;
    return { pairDelta: delta, pairLabel };
  }

  function applyTheme() {
    els.html.setAttribute('data-theme', state.theme);
    const isDark = state.theme === 'dark';
    els.themeToggle.setAttribute('aria-pressed', String(isDark));
    els.themeIcon.textContent = isDark ? '☀️' : '🌙';
    els.themeLabel.textContent = isDark ? '浅色主题' : '暗色主题';
  }

  function renderPresetButtons() {
    const items = E.PRESETS.map((p) => {
      const active = state.sentence.id === p.id;
      return (
        `<button type="button" class="preset-btn${active ? ' is-active' : ''}" ` +
        `role="tab" aria-selected="${active ? 'true' : 'false'}" ` +
        `data-preset="${p.id}" title="${escapeAttr(p.text)}">` +
          `${escapeHtml(p.label)}` +
        `</button>`
      );
    });
    if (state.sentence.id === 'custom') {
      items.push(
        `<button type="button" class="preset-btn is-active" role="tab" aria-selected="true" data-preset="custom">` +
          `自定义 (${state.sentence.tokens.length} 词)` +
        `</button>`
      );
    }
    els.presetGroup.innerHTML = items.join('');
  }

  function renderHeadTabs() {
    const headAttr = state.activeHead === 'all' ? 'all' : String(state.activeHead);
    els.labRoot.setAttribute('data-head', headAttr);

    const isAll = state.activeHead === 'all';
    const tabs = [
      `<button type="button" class="head-tab${isAll ? ' is-active' : ''}" role="tab" ` +
      `aria-selected="${isAll ? 'true' : 'false'}" data-head="all" style="--tab-color:var(--head-avg);">` +
        `<span class="head-dot" style="background:var(--head-avg);"></span>` +
        `<span>全部合并</span>` +
      `</button>`
    ];

    for (const hd of E.HEAD_DEFS) {
      const active = state.activeHead === hd.id;
      const colorVar = `var(--head-${hd.id})`;
      tabs.push(
        `<button type="button" class="head-tab${active ? ' is-active' : ''}" role="tab" ` +
        `aria-selected="${active ? 'true' : 'false'}" data-head="${hd.id}" style="--tab-color:${colorVar};" ` +
        `title="${escapeAttr(hd.desc)}">` +
          `<span class="head-dot" style="background:${colorVar};"></span>` +
          `<span>${escapeHtml(hd.shortName)} · ${escapeHtml(hd.name)}</span>` +
        `</button>`
      );
    }
    els.headTabs.innerHTML = tabs.join('');
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeAttr(s) {
    return escapeHtml(s);
  }

  function syncToolbarAndBadges(data) {
    const n = data.sentence.tokens.length;
    const scaleBase = state.useScaling ? E.SQRT_DK : 1.0;
    const effDiv = scaleBase * state.temperature;

    // Sentence note
    els.sentenceNote.textContent = data.sentence.note || '';

    // Contrast button state
    const isPair = state.sentence.id === 'en-1a' || state.sentence.id === 'en-1b';
    els.contrastBtn.classList.toggle('is-active', Boolean(state.showDelta && isPair));
    els.contrastBtn.setAttribute('aria-pressed', String(Boolean(state.showDelta && isPair)));
    if (state.sentence.id === 'en-1a') {
      els.contrastLabel.textContent = state.showDelta ? '切换至 1B (wide)' : '1A ↔ 1B 消歧对比';
    } else if (state.sentence.id === 'en-1b') {
      els.contrastLabel.textContent = state.showDelta ? '切换至 1A (tired)' : '1A ↔ 1B 消歧对比';
    } else {
      els.contrastLabel.textContent = '1A ↔ 1B 消歧对比';
    }

    // Causal toggle
    els.causalToggle.classList.toggle('is-active', state.causal);
    els.causalToggle.setAttribute('aria-checked', String(state.causal));
    els.causalState.textContent = state.causal ? '开' : '关';

    // Scale toggle
    els.scaleToggle.classList.toggle('is-active', state.useScaling);
    els.scaleToggle.setAttribute('aria-pressed', String(state.useScaling));
    els.scaleState.textContent = state.useScaling ? `开 (${E.SQRT_DK.toFixed(1)})` : '关 (1.0)';

    // Temperature readout & chips
    els.tempSlider.value = String(state.temperature);
    els.tempVal.textContent = state.temperature.toFixed(2);
    els.tempEff.textContent = `有效除数 ${effDiv.toFixed(2)}`;
    for (const chip of els.tempChips) {
      const chipVal = Number(chip.dataset.temp);
      chip.classList.toggle('is-active', Math.abs(chipVal - state.temperature) < 0.026);
    }

    // Panel badges
    if (state.activeHead === 'all') {
      els.arcsModeBadge.textContent = '全部合并（4 头分工）';
    } else {
      const hd = E.HEAD_DEFS[state.activeHead];
      els.arcsModeBadge.textContent = `${hd.shortName} · ${hd.name}`;
    }
    els.hmDimBadge.textContent = `${n} × ${n}${state.causal ? ' · 因果掩码' : ''}`;
    els.pipeStepBadge.textContent = `当前聚焦：${STEP_NAMES[state.activeStep] || STEP_NAMES[4]}`;
  }

  // Callbacks shared across renders
  const arcCallbacks = {
    onHoverToken(side, idx) {
      const n = state.sentence.tokens.length;
      const safe = clampIdx(idx, n);
      if (side === 'query') {
        if (state.hoverQuery === safe && state.hoverKey === null) return;
        state.hoverQuery = safe;
        state.hoverKey = null;
      } else {
        if (state.hoverKey === safe) return;
        state.hoverKey = safe;
      }
      renderAll();
    },
    onLeaveToken() {
      if (state.hoverQuery === null && state.hoverKey === null) return;
      state.hoverQuery = null;
      state.hoverKey = null;
      renderAll();
    },
    onClickToken(side, idx) {
      const n = state.sentence.tokens.length;
      const safe = clampIdx(idx, n);
      const data = computeActiveData();
      if (side === 'query') {
        if (state.locked && state.queryIndex === safe && state.hoverKey === null) {
          state.locked = false;
        } else {
          state.queryIndex = safe;
          state.keyIndex = pickBestKey(data, state.activeHead, safe, state.causal);
          state.locked = true;
        }
      } else {
        state.keyIndex = safe;
        state.locked = true;
      }
      state.hoverQuery = null;
      state.hoverKey = null;
      renderAll();
    }
  };

  const heatmapCallbacks = {
    onHoverCell(q, k) {
      const n = state.sentence.tokens.length;
      const sq = clampIdx(q, n);
      const sk = clampIdx(k, n);
      if (state.hoverQuery === sq && state.hoverKey === sk) return;
      state.hoverQuery = sq;
      state.hoverKey = sk;
      renderAll();
    },
    onLeaveCell() {
      if (state.hoverQuery === null && state.hoverKey === null) return;
      state.hoverQuery = null;
      state.hoverKey = null;
      renderAll();
    },
    onClickCell(q, k) {
      const n = state.sentence.tokens.length;
      const sq = clampIdx(q, n);
      const sk = clampIdx(k, n);
      if (state.locked && state.queryIndex === sq && state.keyIndex === sk) {
        state.locked = false;
      } else {
        state.queryIndex = sq;
        state.keyIndex = sk;
        state.locked = true;
      }
      state.hoverQuery = null;
      state.hoverKey = null;
      renderAll();
    }
  };

  const thumbCallbacks = {
    onSelectHead(headId) {
      setActiveHead(headId);
    }
  };

  const pipeCallbacks = {
    onSelectStep(stepNum) {
      const s = Number(stepNum);
      if (s >= 1 && s <= 6) {
        state.activeStep = s;
        renderAll();
        // Gently scroll sandbox into comfortable view on smaller screens
        const targetZone = els.sandboxRoot.querySelector(`[data-step-zone="${s}"]`);
        if (targetZone && window.innerWidth <= 900 && typeof targetZone.scrollIntoView === 'function') {
          targetZone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
    }
  };

  const sandboxCallbacks = {
    onSelectSandboxHead(h) {
      const id = Number(h);
      if (id >= 0 && id < E.HEAD_DEFS.length) {
        state.sandboxHead = id;
        renderAll();
      }
    }
  };

  function setActiveHead(nextHead) {
    state.activeHead = nextHead;
    if (nextHead !== 'all') {
      state.sandboxHead = Number(nextHead);
    }
    const data = computeActiveData();
    state.keyIndex = pickBestKey(data, state.activeHead, clampIdx(state.queryIndex, data.sentence.tokens.length), state.causal);
    renderAll();
  }

  function loadSentence(sentenceObj, opts = {}) {
    state.sentence = sentenceObj;
    const len = sentenceObj.tokens.length;
    const preserveQuery = opts.preserveQuery && state.queryIndex < len;
    state.queryIndex = preserveQuery ? state.queryIndex : clampIdx(sentenceObj.focusIndex, len);
    state.hoverQuery = null;
    state.hoverKey = null;
    state.locked = true;
    state.showDelta = Boolean(opts.showDelta);

    const data = computeActiveData();
    state.keyIndex = opts.preserveKey && state.keyIndex < len
      ? state.keyIndex
      : pickBestKey(data, state.activeHead, state.queryIndex, state.causal);

    if (sentenceObj.id !== 'custom') {
      els.customInput.value = '';
    }
    renderAll();
  }

  function renderAll() {
    applyTheme();
    renderPresetButtons();
    renderHeadTabs();

    const data = computeActiveData();
    const len = data.sentence.tokens.length;
    state.queryIndex = clampIdx(state.queryIndex, len);
    state.keyIndex = clampIdx(state.keyIndex, len);

    const activeQuery = state.hoverQuery !== null ? clampIdx(state.hoverQuery, len) : state.queryIndex;
    const activeKey = state.hoverKey !== null
      ? clampIdx(state.hoverKey, len)
      : (state.hoverQuery !== null ? pickBestKey(data, state.activeHead, activeQuery, state.causal) : state.keyIndex);

    const { pairDelta, pairLabel } = computeActivePairInfo(data);

    const viewState = {
      activeHead: state.activeHead,
      sandboxHead: state.sandboxHead,
      queryIndex: activeQuery,
      keyIndex: activeKey,
      hoverQuery: state.hoverQuery,
      hoverKey: state.hoverKey,
      locked: state.locked,
      causal: state.causal,
      showDelta: state.showDelta,
      pairDelta,
      pairLabel,
      activeStep: state.activeStep,
      theme: state.theme
    };

    syncToolbarAndBadges(data);
    Arcs.renderArcs(els.arcsRoot, data, viewState, arcCallbacks);
    Panels.renderHeadThumbnails(els.headThumbsRoot, data, viewState, thumbCallbacks);
    Panels.renderHeatmap(els.heatmapRoot, data, viewState, heatmapCallbacks);
    Panels.renderPipeline(els.pipelineRoot, data, viewState, pipeCallbacks);
    Panels.renderSandbox(els.sandboxRoot, data, viewState, sandboxCallbacks);
  }

  // Event bindings
  els.themeToggle.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    saveTheme(state.theme);
    renderAll();
  });

  els.presetGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.preset-btn');
    if (!btn) return;
    const id = btn.dataset.preset;
    if (id === 'custom') return;
    const preset = E.getPresetById(id);
    const keepDelta = Boolean(state.showDelta && preset.pairId && state.sentence.pairId);
    loadSentence(preset, {
      preserveQuery: keepDelta,
      preserveKey: false,
      showDelta: keepDelta
    });
  });

  els.contrastBtn.addEventListener('click', () => {
    if (state.sentence.id === 'en-1a') {
      const p1b = E.getPresetById('en-1b');
      state.activeHead = 0;
      state.sandboxHead = 0;
      state.queryIndex = p1b.focusIndex;
      loadSentence(p1b, { preserveQuery: true, showDelta: true });
    } else if (state.sentence.id === 'en-1b') {
      const p1a = E.getPresetById('en-1a');
      state.activeHead = 0;
      state.sandboxHead = 0;
      state.queryIndex = p1a.focusIndex;
      loadSentence(p1a, { preserveQuery: true, showDelta: true });
    } else {
      const p1a = E.getPresetById('en-1a');
      state.activeHead = 0;
      state.sandboxHead = 0;
      loadSentence(p1a, { showDelta: true });
    }
  });

  els.customForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = els.customInput.value.trim();
    if (!raw) {
      els.customInput.focus();
      return;
    }
    const custom = E.buildCustomSentence(raw);
    loadSentence(custom, { showDelta: false });
  });

  els.headTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.head-tab');
    if (!btn) return;
    const val = btn.dataset.head;
    setActiveHead(val === 'all' ? 'all' : Number(val));
  });

  els.causalToggle.addEventListener('click', () => {
    state.causal = !state.causal;
    const data = computeActiveData();
    if (state.causal && state.keyIndex > state.queryIndex) {
      state.keyIndex = pickBestKey(data, state.activeHead, state.queryIndex, true);
    }
    renderAll();
  });

  els.scaleToggle.addEventListener('click', () => {
    state.useScaling = !state.useScaling;
    renderAll();
  });

  els.tempSlider.addEventListener('input', (e) => {
    state.temperature = Number(e.target.value);
    renderAll();
  });

  for (const chip of els.tempChips) {
    chip.addEventListener('click', () => {
      state.temperature = Number(chip.dataset.temp);
      renderAll();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      state.hoverQuery = null;
      state.hoverKey = null;
      state.locked = false;
      renderAll();
    }
  });

  // Boot
  renderAll();
})();
