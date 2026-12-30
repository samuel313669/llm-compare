/**
 * Transformer Self-Attention Interactive Lab — Application Controller & State Store
 * Coordinates Sentence Presets/Custom Input, Multi-Head Switcher, Causal Mask,
 * Temperature Slider, ArcsView, HeatmapView, PipelineView, Theme & Keyboard Navigation.
 */
(function (global) {
  'use strict';

  const AttnLab = (global.AttnLab = global.AttnLab || {});

  function initApp() {
    const Engine = AttnLab.Engine;
    const ArcsView = AttnLab.ArcsView;
    const HeatmapView = AttnLab.HeatmapView;
    const PipelineView = AttnLab.PipelineView;

    if (!Engine || !ArcsView || !HeatmapView || !PipelineView) {
      return;
    }

    // ---- DOM Elements ----
    const appEl = document.getElementById('app');
    const presetTabsEl = document.getElementById('preset-tabs');
    const btnCompareAb = document.getElementById('btn-compare-ab');
    const compareAbLabelEl = document.getElementById('compare-ab-label');
    const customFormEl = document.getElementById('custom-form');
    const customInputEl = document.getElementById('custom-input');
    const insightTagEl = document.getElementById('insight-tag');
    const insightTextEl = document.getElementById('insight-text');

    const headSelectorEl = document.getElementById('head-selector');
    const btnCausalMask = document.getElementById('btn-causal-mask');
    const maskToggleLabelEl = document.getElementById('mask-toggle-label');
    const tempSliderEl = document.getElementById('temp-slider');
    const tempValEl = document.getElementById('temp-val');
    const tempPresetsEl = document.getElementById('temp-presets');
    const metricEntropyEl = document.getElementById('metric-entropy');
    const metricPeakEl = document.getElementById('metric-peak');

    const arcsMetaEl = document.getElementById('arcs-meta');
    const hmMetaEl = document.getElementById('hm-meta');
    const pipeMetaEl = document.getElementById('pipe-meta');
    const arcsContainer = document.getElementById('arcs-container');
    const heatmapContainer = document.getElementById('heatmap-container');
    const pipelineContainer = document.getElementById('pipeline-container');

    const themeToggleBtn = document.getElementById('theme-toggle');
    const themeIconEl = document.getElementById('theme-icon');
    const themeLabelEl = document.getElementById('theme-label');

    // ---- Initial Model & Reactive State ----
    const initialModel = Engine.buildSentenceModel('en-tired');
    const state = {
      model: initialModel,
      evaluation: null,
      activeHead: 0, // 0 | 1 | 2 | 3 | 'all'
      pinnedQueryIndex: initialModel.defaultQueryIndex,
      hoveredQueryIndex: null,
      pinnedKeyIndex: initialModel.defaultKeyIndex,
      hoveredKeyIndex: null,
      causalMask: false,
      temperature: 1.0,
      activeStep: 4, // Start on Step 4 (Scaled Dot Product) or Step 5 so Q/K/V math is immediately visible
      theme: 'light',
      isCustomSentence: false,
    };

    // ---- Helpers ----
    function getBestKeyForQuery(evaluation, head, queryIdx, causalMask) {
      const weights =
        head === 'all'
          ? evaluation.combinedWeights[queryIdx]
          : evaluation.headResults[head].weights[queryIdx];
      let bestIdx = 0;
      let bestW = -1;
      for (let j = 0; j < weights.length; j++) {
        if (causalMask && j > queryIdx) continue;
        if (weights[j] > bestW) {
          bestW = weights[j];
          bestIdx = j;
        }
      }
      return bestIdx;
    }

    function recompute() {
      state.evaluation = Engine.evaluateModel(state.model, {
        temperature: state.temperature,
        causalMask: state.causalMask,
      });
    }

    function getActiveAccentColor() {
      const isDark = state.theme === 'dark';
      if (state.activeHead === 'all') {
        return isDark ? '#818CF8' : '#4F46E5';
      }
      const head = Engine.HEADS[state.activeHead] || Engine.HEADS[0];
      return isDark ? head.darkColor : head.color;
    }

    function buildViewState() {
      const N = state.model.tokens.length;
      const pinnedQ = Math.max(0, Math.min(N - 1, state.pinnedQueryIndex));
      const activeQ = state.hoveredQueryIndex !== null ? state.hoveredQueryIndex : pinnedQ;
      const pinnedK = Math.max(0, Math.min(N - 1, state.pinnedKeyIndex));
      const activeK = state.hoveredKeyIndex !== null ? state.hoveredKeyIndex : pinnedK;

      return {
        evaluation: state.evaluation,
        model: state.model,
        activeHead: state.activeHead,
        activeQueryIndex: activeQ,
        pinnedQueryIndex: pinnedQ,
        hoveredQueryIndex: state.hoveredQueryIndex,
        activeKeyIndex: activeK,
        pinnedKeyIndex: pinnedK,
        hoveredKeyIndex: state.hoveredKeyIndex,
        causalMask: state.causalMask,
        temperature: state.temperature,
        activeStep: state.activeStep,
        theme: state.theme,
      };
    }

    // ---- Build Static Control Buttons ----
    function buildPresetTabs() {
      presetTabsEl.textContent = '';
      Engine.PRESETS.forEach(function (preset) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'preset-btn';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('data-preset-id', preset.id);
        btn.title = preset.text;

        const badge = document.createElement('span');
        badge.className = 'preset-badge';
        badge.textContent = preset.badge;

        const label = document.createElement('span');
        label.textContent = preset.shortLabel;

        btn.appendChild(badge);
        btn.appendChild(label);
        btn.addEventListener('click', function () {
          selectPreset(preset.id);
        });
        presetTabsEl.appendChild(btn);
      });
    }

    function buildHeadSelector() {
      headSelectorEl.textContent = '';
      Engine.HEADS.forEach(function (head) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'head-btn';
        btn.setAttribute('data-head', String(head.id));
        btn.title = head.description;

        const dot = document.createElement('span');
        dot.className = 'head-dot';
        dot.style.backgroundColor = head.color;

        const txt = document.createElement('span');
        txt.textContent = head.name;

        const sub = document.createElement('span');
        sub.className = 'head-btn-sub';
        sub.textContent = head.title;

        btn.appendChild(dot);
        btn.appendChild(txt);
        btn.appendChild(sub);
        btn.addEventListener('click', function () {
          setActiveHead(head.id);
        });
        headSelectorEl.appendChild(btn);
      });

      // Merged "All Heads" button
      const allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.className = 'head-btn';
      allBtn.setAttribute('data-head', 'all');
      allBtn.title = '同时叠加全部 4 个注意力头并展示分工差异';

      const allDot = document.createElement('span');
      allDot.className = 'head-dot';
      allDot.style.background = 'conic-gradient(#4F46E5, #0D9488, #D97706, #9333EA, #4F46E5)';

      const allTxt = document.createElement('span');
      allTxt.textContent = '全部合并';

      const allSub = document.createElement('span');
      allSub.className = 'head-btn-sub';
      allSub.textContent = 'All Heads';

      allBtn.appendChild(allDot);
      allBtn.appendChild(allTxt);
      allBtn.appendChild(allSub);
      allBtn.addEventListener('click', function () {
        setActiveHead('all');
      });
      headSelectorEl.appendChild(allBtn);
    }

    // ---- Sync Shell UI & All Child Views ----
    function renderAll() {
      const vs = buildViewState();
      const N = vs.model.tokens.length;
      const isDark = state.theme === 'dark';

      // Theme & Dynamic Accent & Pipeline Region Highlight Attribute
      document.documentElement.setAttribute('data-theme', state.theme);
      appEl.setAttribute('data-pipeline-step', String(state.activeStep));
      appEl.style.setProperty('--accent', getActiveAccentColor());

      // Theme button
      themeIconEl.innerHTML = isDark ? '&#9728;' : '&#9790;';
      themeLabelEl.textContent = isDark ? '浅色模式' : '深色模式';

      // Preset tabs active state
      const presetBtns = presetTabsEl.querySelectorAll('.preset-btn');
      presetBtns.forEach(function (btn) {
        const isAct = !state.isCustomSentence && btn.getAttribute('data-preset-id') === state.model.presetId;
        btn.classList.toggle('is-active', isAct);
        btn.setAttribute('aria-selected', String(isAct));
      });

      // 1A <-> 1B quick compare button label
      if (state.model.presetId === 'en-tired') {
        compareAbLabelEl.textContent = '一键切换对比 1B (wide)';
      } else if (state.model.presetId === 'en-wide') {
        compareAbLabelEl.textContent = '一键切回对比 1A (tired)';
      } else {
        compareAbLabelEl.textContent = '体验 1A vs 1B 消歧对比';
      }

      // Insight banner
      if (state.model.preset) {
        insightTagEl.textContent = state.causalMask ? 'GPT 因果掩码解读' : '语义消歧洞察';
        insightTextEl.textContent = state.causalMask
          ? state.model.preset.causalInsight
          : state.model.preset.insight;
      } else {
        insightTagEl.textContent = '自定义句分析';
        insightTextEl.textContent = state.causalMask
          ? '已自动切分为 ' + N + ' 个词元（GPT 因果掩码模式）：每个词元仅可关注自身及左侧历史词元，右侧未来词权重已遮蔽为 -∞ → 0%。'
          : '已自动切分为 ' + N + ' 个词元：试着悬停代词、动词或核心名词，并切换不同注意力头与温度参数，观察模型如何动态聚合上下文语义。';
      }

      // Head buttons active state & theme-aware dot color
      const headBtns = headSelectorEl.querySelectorAll('.head-btn');
      headBtns.forEach(function (btn) {
        const val = btn.getAttribute('data-head');
        const isAct = (val === 'all' && state.activeHead === 'all') || (val !== 'all' && Number(val) === state.activeHead);
        btn.classList.toggle('is-active', isAct);
        btn.setAttribute('aria-pressed', String(isAct));
        if (val !== 'all') {
          const headObj = Engine.HEADS[Number(val)];
          const dot = btn.querySelector('.head-dot');
          if (headObj && dot) {
            dot.style.backgroundColor = isDark ? headObj.darkColor : headObj.color;
          }
        }
      });

      // Causal Mask switch
      btnCausalMask.classList.toggle('is-active', state.causalMask);
      btnCausalMask.setAttribute('aria-checked', String(state.causalMask));
      maskToggleLabelEl.textContent = state.causalMask
        ? '因果掩码：开启（GPT 解码）'
        : '因果掩码：关闭（Encoder 双向）';

      // Temperature readout & quick chips
      tempSliderEl.value = state.temperature.toFixed(2);
      tempValEl.textContent = 'τ=' + state.temperature.toFixed(2) + ' (÷' + state.evaluation.effectiveScale.toFixed(2) + ')';
      const tempChips = tempPresetsEl.querySelectorAll('.temp-chip');
      tempChips.forEach(function (chip) {
        const chipTemp = Number(chip.getAttribute('data-temp'));
        chip.classList.toggle('is-active', Math.abs(chipTemp - state.temperature) < 0.03);
      });

      // Live Telemetry: Shannon Entropy & Peak Weight for active Query
      const qi = vs.activeQueryIndex;
      const entropy =
        state.activeHead === 'all'
          ? state.evaluation.combinedEntropies[qi]
          : state.evaluation.headResults[state.activeHead].entropies[qi];
      const activeWeights =
        state.activeHead === 'all'
          ? state.evaluation.combinedWeights[qi]
          : state.evaluation.headResults[state.activeHead].weights[qi];
      let peakW = 0;
      for (let j = 0; j < activeWeights.length; j++) {
        if (activeWeights[j] > peakW) peakW = activeWeights[j];
      }
      metricEntropyEl.textContent = entropy.toFixed(2) + ' bits';
      metricPeakEl.textContent = (peakW * 100).toFixed(1) + '%';

      // Panel metadata badges
      arcsMetaEl.textContent = 'N = ' + N + ' Tokens';
      hmMetaEl.textContent = N + ' × ' + N + (state.causalMask ? ' · Causal' : ' · Full');
      pipeMetaEl.textContent = 'd_model = ' + Engine.D_MODEL + ' · √d_k = ' + Engine.SQRT_DK.toFixed(2);

      // Update all 3 synchronized visualizations
      ArcsView.update(vs);
      HeatmapView.update(vs);
      PipelineView.update(vs);
    }

    // ---- State Mutators ----
    function selectPreset(presetId, preserveWinogradFocus) {
      const prevPresetId = state.model.presetId;
      const nextModel = Engine.buildSentenceModel(presetId);
      state.model = nextModel;
      state.isCustomSentence = false;
      state.hoveredQueryIndex = null;
      state.hoveredKeyIndex = null;

      // Seamless 1A <-> 1B transition: keep "it" locked and jump key to new strongest antecedent!
      if (
        preserveWinogradFocus &&
        ((prevPresetId === 'en-tired' && presetId === 'en-wide') ||
          (prevPresetId === 'en-wide' && presetId === 'en-tired'))
      ) {
        state.pinnedQueryIndex = nextModel.defaultQueryIndex; // "it" (7)
      } else {
        state.pinnedQueryIndex = nextModel.defaultQueryIndex;
      }

      recompute();
      state.pinnedKeyIndex = state.causalMask
        ? getBestKeyForQuery(state.evaluation, state.activeHead, state.pinnedQueryIndex, true)
        : nextModel.defaultKeyIndex;

      customInputEl.value = nextModel.rawText;
      renderAll();
    }

    function applyCustomSentence(rawText) {
      const trimmed = String(rawText || '').trim();
      if (!trimmed) return;

      // Check if matches built-in preset
      const matchedPreset = Engine.PRESETS.find(function (p) {
        return p.text.trim() === trimmed;
      });
      if (matchedPreset) {
        selectPreset(matchedPreset.id);
        return;
      }

      const nextModel = Engine.buildSentenceModel(trimmed);
      state.model = nextModel;
      state.isCustomSentence = true;
      state.hoveredQueryIndex = null;
      state.hoveredKeyIndex = null;
      state.pinnedQueryIndex = nextModel.defaultQueryIndex;

      recompute();
      state.pinnedKeyIndex = getBestKeyForQuery(
        state.evaluation,
        state.activeHead,
        state.pinnedQueryIndex,
        state.causalMask
      );
      renderAll();
    }

    function setActiveHead(headIdOrAll) {
      state.activeHead = headIdOrAll;
      // Refresh pinned key to strongest match for this head so pipeline stays maximally informative
      state.pinnedKeyIndex = getBestKeyForQuery(
        state.evaluation,
        state.activeHead,
        state.pinnedQueryIndex,
        state.causalMask
      );
      renderAll();
    }

    function toggleCausalMask() {
      state.causalMask = !state.causalMask;
      recompute();
      // If pinned key became masked, keep or allow user to inspect -∞; if user hasn't explicitly clicked, keep current key so they can see -∞ or re-focus cleanly
      renderAll();
    }

    function setTemperature(val) {
      const clamped = Math.max(0.15, Math.min(3.5, Number(val) || 1.0));
      state.temperature = Math.round(clamped * 100) / 100;
      recompute();
      renderAll();
    }

    function setActiveStep(stepNum) {
      const s = Math.max(1, Math.min(6, Number(stepNum) || 1));
      state.activeStep = s;
      renderAll();
    }

    function toggleTheme() {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      renderAll();
    }

    // ---- Wire View Callbacks ----
    const sharedCallbacks = {
      onHoverQuery: function (idxOrNull) {
        state.hoveredQueryIndex = idxOrNull;
        if (idxOrNull !== null) {
          state.hoveredKeyIndex = null;
        }
        renderAll();
      },
      onPinQuery: function (idx) {
        state.pinnedQueryIndex = idx;
        state.hoveredQueryIndex = null;
        state.hoveredKeyIndex = null;
        state.pinnedKeyIndex = getBestKeyForQuery(
          state.evaluation,
          state.activeHead,
          idx,
          state.causalMask
        );
        renderAll();
      },
      onHoverKey: function (idxOrNull) {
        state.hoveredKeyIndex = idxOrNull;
        renderAll();
      },
      onPinKey: function (idx) {
        state.pinnedKeyIndex = idx;
        state.hoveredKeyIndex = null;
        renderAll();
      },
      onHoverCell: function (queryIdx, keyIdx) {
        if (queryIdx === null || keyIdx === null) {
          state.hoveredQueryIndex = null;
          state.hoveredKeyIndex = null;
        } else {
          state.hoveredQueryIndex = queryIdx;
          state.hoveredKeyIndex = keyIdx;
        }
        renderAll();
      },
      onPinCell: function (queryIdx, keyIdx) {
        state.pinnedQueryIndex = queryIdx;
        state.pinnedKeyIndex = keyIdx;
        state.hoveredQueryIndex = null;
        state.hoveredKeyIndex = null;
        renderAll();
      },
      onSelectStep: function (stepNum) {
        setActiveStep(stepNum);
      },
      onSelectHead: function (headIdOrAll) {
        setActiveHead(headIdOrAll);
      },
    };

    // ---- Mount Controls & Views ----
    buildPresetTabs();
    buildHeadSelector();
    ArcsView.mount(arcsContainer, sharedCallbacks);
    HeatmapView.mount(heatmapContainer, sharedCallbacks);
    PipelineView.mount(pipelineContainer, sharedCallbacks);

    // Control event listeners
    btnCompareAb.addEventListener('click', function () {
      const target = state.model.presetId === 'en-tired' ? 'en-wide' : 'en-tired';
      selectPreset(target, true);
    });

    customFormEl.addEventListener('submit', function (e) {
      e.preventDefault();
      applyCustomSentence(customInputEl.value);
    });

    btnCausalMask.addEventListener('click', toggleCausalMask);

    tempSliderEl.addEventListener('input', function (e) {
      setTemperature(e.target.value);
    });

    tempPresetsEl.addEventListener('click', function (e) {
      const chip = e.target.closest('.temp-chip');
      if (!chip) return;
      setTemperature(chip.getAttribute('data-temp'));
    });

    themeToggleBtn.addEventListener('click', toggleTheme);

    // Keyboard Shortcuts (ignored while typing inside input/textarea)
    document.addEventListener('keydown', function (e) {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const N = state.model.tokens.length;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        sharedCallbacks.onPinQuery((state.pinnedQueryIndex + 1) % N);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        sharedCallbacks.onPinQuery((state.pinnedQueryIndex - 1 + N) % N);
      } else if (e.key >= '1' && e.key <= '6') {
        setActiveStep(Number(e.key));
      } else if (e.key === 'm' || e.key === 'M') {
        toggleCausalMask();
      } else if (e.key === 't' || e.key === 'T') {
        toggleTheme();
      }
    });

    // Expose debug/inspection handle cleanly on window.AttnLab.App
    AttnLab.App = {
      getState: buildViewState,
      selectPreset: selectPreset,
      applyCustomSentence: applyCustomSentence,
      setActiveHead: setActiveHead,
      toggleCausalMask: toggleCausalMask,
      setTemperature: setTemperature,
      setActiveStep: setActiveStep,
      toggleTheme: toggleTheme,
    };

    // Initial render
    customInputEl.value = state.model.rawText;
    recompute();
    renderAll();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initApp);
    } else {
      initApp();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
