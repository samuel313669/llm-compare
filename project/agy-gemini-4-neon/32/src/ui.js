// ============================================================================
// Module 7: Control-Room Dashboard UI Controller & DOM Bindings
// Zero external dependencies, tabular numerals, zero DOM thrashing at 60 FPS
// Exposes global.TrafficUI = { PRESETS, createUI }
// ============================================================================
(function (global) {
  'use strict';

  const PRESETS = {
    balanced: {
      ew: 1.0,
      ns: 1.0,
      leftRatio: 0.28,
      label: '均衡日常 (1x/1x)'
    },
    ew_tidal: {
      ew: 3.0,
      ns: 0.4,
      leftRatio: 0.28,
      label: '早高峰东西潮汐 (3x/0.4x)'
    },
    ns_tidal: {
      ew: 0.4,
      ns: 3.0,
      leftRatio: 0.28,
      label: '晚高峰南北潮汐 (0.4x/3x)'
    },
    ew_only: {
      ew: 2.2,
      ns: 0.0,
      leftRatio: 0.28,
      label: '单向空道测试 (2.2x/0x)'
    },
    heavy: {
      ew: 2.4,
      ns: 2.4,
      leftRatio: 0.28,
      label: '全向重度高峰 (2.4x/2.4x)'
    }
  };

  const PRESET_KEYS = Object.keys(PRESETS);

  function toFinite(val, fallback) {
    return typeof val === 'number' && isFinite(val) ? val : fallback;
  }

  function formatClock(seconds) {
    const s = Math.max(0, Math.floor(toFinite(seconds, 0)));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    const mm = mins < 10 ? '0' + mins : String(mins);
    const ss = secs < 10 ? '0' + secs : String(secs);
    return mm + ':' + ss;
  }

  function setText(el, text) {
    if (!el) return;
    if (el.textContent !== text) {
      el.textContent = text;
    }
  }

  function updateSliderTrack(input) {
    if (!input) return;
    const min = parseFloat(input.min);
    const max = parseFloat(input.max);
    const val = parseFloat(input.value);
    const span = max - min;
    const pct = span > 0 ? Math.max(0, Math.min(100, ((val - min) / span) * 100)) : 0;
    input.style.setProperty('--pct', pct.toFixed(1) + '%');
  }

  function findMatchingPreset(ew, ns, leftRatio) {
    for (let i = 0; i < PRESET_KEYS.length; i++) {
      const key = PRESET_KEYS[i];
      const p = PRESETS[key];
      if (
        Math.abs(ew - p.ew) < 0.05 &&
        Math.abs(ns - p.ns) < 0.05 &&
        Math.abs(leftRatio - p.leftRatio) < 0.015
      ) {
        return key;
      }
    }
    return null;
  }

  function resolveCongestion(queue, summary) {
    if (summary && typeof summary.congestionLevel === 'string' && typeof summary.congestionLabel === 'string') {
      const cls =
        summary.congestionLevel === 'congested'
          ? 'status-congested'
          : summary.congestionLevel === 'moderate'
            ? 'status-moderate'
            : 'status-free';
      return { cls: cls, label: summary.congestionLabel };
    }
    if (queue < 6) return { cls: 'status-free', label: '畅通' };
    if (queue < 14) return { cls: 'status-moderate', label: '缓行' };
    return { cls: 'status-congested', label: '拥堵' };
  }

  function extractComparison(metricsSummary) {
    if (!metricsSummary || typeof metricsSummary !== 'object') {
      return {
        fixed: { duration: 0, avgQueue: 0, avgWait: 0, ready: false },
        adaptive: { duration: 0, avgQueue: 0, avgWait: 0, ready: false }
      };
    }

    const comp = metricsSummary.comparison || metricsSummary.byMode || metricsSummary.modes || metricsSummary;
    const f = comp && comp.fixed ? comp.fixed : {};
    const a = comp && comp.adaptive ? comp.adaptive : {};

    const fDur = Math.max(0, toFinite(f.duration, toFinite(f.durationSec, 0)));
    const aDur = Math.max(0, toFinite(a.duration, toFinite(a.durationSec, 0)));

    return {
      fixed: {
        duration: fDur,
        avgQueue: Math.max(0, toFinite(f.avgQueue, 0)),
        avgWait: Math.max(0, toFinite(f.avgWait, 0)),
        ratePerMin: Math.max(0, toFinite(f.ratePerMin, 0)),
        ready: typeof f.ready === 'boolean' ? f.ready : fDur >= 5
      },
      adaptive: {
        duration: aDur,
        avgQueue: Math.max(0, toFinite(a.avgQueue, 0)),
        avgWait: Math.max(0, toFinite(a.avgWait, 0)),
        ratePerMin: Math.max(0, toFinite(a.ratePerMin, 0)),
        ready: typeof a.ready === 'boolean' ? a.ready : aDur >= 5
      }
    };
  }

  function formatReductionBadge(label, fixedVal, adaptiveVal) {
    if (fixedVal <= 0.05 && adaptiveVal <= 0.05) {
      return { text: label + ' 0%', cls: 'is-neutral' };
    }
    if (fixedVal <= 0.05) {
      return { text: label + ' --', cls: 'is-neutral' };
    }
    const pct = Math.round(((fixedVal - adaptiveVal) / fixedVal) * 100);
    if (pct > 0) {
      return { text: label + ' -' + pct + '%', cls: 'is-better' };
    }
    if (pct < 0) {
      return { text: label + ' +' + Math.abs(pct) + '%', cls: 'is-worse' };
    }
    return { text: label + ' 0%', cls: 'is-neutral' };
  }

  function formatGainBadge(label, fixedVal, adaptiveVal) {
    if (fixedVal <= 0.05 && adaptiveVal <= 0.05) {
      return { text: label + ' 0%', cls: 'is-neutral' };
    }
    if (fixedVal <= 0.05) {
      return { text: label + ' --', cls: 'is-neutral' };
    }
    const pct = Math.round(((adaptiveVal - fixedVal) / fixedVal) * 100);
    if (pct > 0) {
      return { text: label + ' +' + pct + '%', cls: 'is-better' };
    }
    if (pct < 0) {
      return { text: label + ' ' + pct + '%', cls: 'is-worse' };
    }
    return { text: label + ' 0%', cls: 'is-neutral' };
  }

  function createUI(handlers) {
    const h = handlers && typeof handlers === 'object' ? handlers : {};

    const els = {
      simClock: document.getElementById('simClock'),
      btnModeFixed: document.getElementById('btnModeFixed'),
      btnModeAdaptive: document.getElementById('btnModeAdaptive'),
      badgeManual: document.getElementById('badgeManual'),
      speedBtns: Array.prototype.slice.call(document.querySelectorAll('[data-speed]')),
      btnPause: document.getElementById('btnPause'),
      btnPauseLabel: document.querySelector('#btnPause .ctrl-label'),
      btnReset: document.getElementById('btnReset'),
      toggleSensors: document.getElementById('toggleSensors'),

      kpiThroughput: document.getElementById('kpiThroughput'),
      kpiFlowRate: document.getElementById('kpiFlowRate'),
      kpiQueue: document.getElementById('kpiQueue'),
      kpiQueueBadge: document.getElementById('kpiQueueBadge'),
      kpiAvgWait: document.getElementById('kpiAvgWait'),
      kpiSkipped: document.getElementById('kpiSkipped'),

      chartPeakAvg: document.getElementById('chartPeakAvg'),
      queueChart: document.getElementById('queueChart'),
      abCompareBox: document.getElementById('abCompareBox'),

      aiDecisionBanner: document.getElementById('aiDecisionBanner'),
      aiDecisionText: document.getElementById('aiDecisionText'),

      phaseBtns: [],
      phaseTimers: [],
      phaseQueues: [],
      phaseAmbTags: [],

      presetBtns: Array.prototype.slice.call(document.querySelectorAll('[data-preset]')),
      sliderEW: document.getElementById('sliderEW'),
      sliderNS: document.getElementById('sliderNS'),
      sliderLeft: document.getElementById('sliderLeft'),
      valEW: document.getElementById('valEW'),
      valNS: document.getElementById('valNS'),
      valLeft: document.getElementById('valLeft')
    };

    for (let p = 0; p < 4; p++) {
      const btn = document.querySelector('[data-phase-btn="' + p + '"]');
      els.phaseBtns.push(btn);
      els.phaseTimers.push(document.getElementById('phaseTimer' + p));
      els.phaseQueues.push(document.getElementById('phaseQueue' + p));
      els.phaseAmbTags.push(btn ? btn.querySelector('.phase-amb-tag') : null);
    }

    let lastEmittedFlow = {
      ew: els.sliderEW ? parseFloat(els.sliderEW.value) : 1.0,
      ns: els.sliderNS ? parseFloat(els.sliderNS.value) : 1.0,
      leftRatio: els.sliderLeft ? parseFloat(els.sliderLeft.value) / 100 : 0.28
    };
    let lastABRenderKey = '';

    // Initialize slider track visuals
    updateSliderTrack(els.sliderEW);
    updateSliderTrack(els.sliderNS);
    updateSliderTrack(els.sliderLeft);

    function setActivePresetHighlight(activeKey) {
      for (let i = 0; i < els.presetBtns.length; i++) {
        const btn = els.presetBtns[i];
        btn.classList.toggle('is-active', btn.getAttribute('data-preset') === activeKey);
      }
    }

    function applyFlowToSliders(ew, ns, leftRatio) {
      const ewVal = Math.max(0, Math.min(3.5, toFinite(ew, 1.0)));
      const nsVal = Math.max(0, Math.min(3.5, toFinite(ns, 1.0)));
      const rawLeft = toFinite(leftRatio, 0.28);
      const leftPct = Math.max(10, Math.min(50, rawLeft <= 1 ? Math.round(rawLeft * 100) : Math.round(rawLeft)));

      if (els.sliderEW && document.activeElement !== els.sliderEW) {
        els.sliderEW.value = ewVal.toFixed(1);
      }
      if (els.sliderNS && document.activeElement !== els.sliderNS) {
        els.sliderNS.value = nsVal.toFixed(1);
      }
      if (els.sliderLeft && document.activeElement !== els.sliderLeft) {
        els.sliderLeft.value = String(leftPct);
      }

      updateSliderTrack(els.sliderEW);
      updateSliderTrack(els.sliderNS);
      updateSliderTrack(els.sliderLeft);

      setText(els.valEW, ewVal.toFixed(1) + 'x');
      setText(els.valNS, nsVal.toFixed(1) + 'x');
      setText(els.valLeft, leftPct + '%');

      lastEmittedFlow = { ew: ewVal, ns: nsVal, leftRatio: leftPct / 100 };
    }

    function readSlidersAndNotify() {
      const ew = els.sliderEW ? parseFloat(els.sliderEW.value) : 1.0;
      const ns = els.sliderNS ? parseFloat(els.sliderNS.value) : 1.0;
      const leftPct = els.sliderLeft ? parseFloat(els.sliderLeft.value) : 28;
      const leftRatio = Math.round(leftPct) / 100;

      updateSliderTrack(els.sliderEW);
      updateSliderTrack(els.sliderNS);
      updateSliderTrack(els.sliderLeft);

      setText(els.valEW, ew.toFixed(1) + 'x');
      setText(els.valNS, ns.toFixed(1) + 'x');
      setText(els.valLeft, Math.round(leftPct) + '%');

      const matched = findMatchingPreset(ew, ns, leftRatio);
      setActivePresetHighlight(matched);

      const changed =
        Math.abs(ew - lastEmittedFlow.ew) > 1e-4 ||
        Math.abs(ns - lastEmittedFlow.ns) > 1e-4 ||
        Math.abs(leftRatio - lastEmittedFlow.leftRatio) > 1e-4;

      if (changed) {
        lastEmittedFlow = { ew: ew, ns: ns, leftRatio: leftRatio };
        if (typeof h.onFlowChange === 'function') {
          h.onFlowChange({ ew: ew, ns: ns, leftRatio: leftRatio });
        }
      }
    }

    // ------------------------------------------------------------------------
    // Bind Event Handlers
    // ------------------------------------------------------------------------
    if (els.btnModeFixed) {
      els.btnModeFixed.addEventListener('click', function () {
        if (typeof h.onModeChange === 'function') h.onModeChange('fixed');
      });
    }

    if (els.btnModeAdaptive) {
      els.btnModeAdaptive.addEventListener('click', function () {
        if (typeof h.onModeChange === 'function') h.onModeChange('adaptive');
      });
    }

    for (let i = 0; i < els.speedBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          const speed = parseFloat(btn.getAttribute('data-speed'));
          if (isFinite(speed) && typeof h.onSpeedChange === 'function') {
            h.onSpeedChange(speed);
          }
        });
      })(els.speedBtns[i]);
    }

    if (els.btnPause) {
      els.btnPause.addEventListener('click', function () {
        if (typeof h.onTogglePause === 'function') {
          h.onTogglePause();
        } else if (typeof h.onPauseToggle === 'function') {
          h.onPauseToggle();
        }
      });
    }

    if (els.btnReset) {
      els.btnReset.addEventListener('click', function () {
        if (typeof h.onReset === 'function') h.onReset();
      });
    }

    if (els.toggleSensors) {
      els.toggleSensors.addEventListener('change', function () {
        const checked = Boolean(els.toggleSensors.checked);
        if (typeof h.onToggleSensors === 'function') {
          h.onToggleSensors(checked);
        } else if (typeof h.onSensorsChange === 'function') {
          h.onSensorsChange(checked);
        }
      });
    }

    for (let p = 0; p < 4; p++) {
      (function (phaseId, btn) {
        if (!btn) return;
        btn.addEventListener('click', function () {
          if (typeof h.onPhaseClick === 'function') {
            h.onPhaseClick(phaseId);
          }
        });
      })(p, els.phaseBtns[p]);
    }

    for (let i = 0; i < els.presetBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          const key = btn.getAttribute('data-preset');
          const preset = PRESETS[key];
          if (!preset) return;

          // Force sliders to preset values immediately
          if (els.sliderEW) els.sliderEW.value = preset.ew.toFixed(1);
          if (els.sliderNS) els.sliderNS.value = preset.ns.toFixed(1);
          if (els.sliderLeft) els.sliderLeft.value = String(Math.round(preset.leftRatio * 100));
          updateSliderTrack(els.sliderEW);
          updateSliderTrack(els.sliderNS);
          updateSliderTrack(els.sliderLeft);
          setText(els.valEW, preset.ew.toFixed(1) + 'x');
          setText(els.valNS, preset.ns.toFixed(1) + 'x');
          setText(els.valLeft, Math.round(preset.leftRatio * 100) + '%');
          lastEmittedFlow = { ew: preset.ew, ns: preset.ns, leftRatio: preset.leftRatio };
          setActivePresetHighlight(key);

          if (typeof h.onPresetSelect === 'function') {
            h.onPresetSelect(key, preset);
          } else if (typeof h.onFlowChange === 'function') {
            h.onFlowChange({ ew: preset.ew, ns: preset.ns, leftRatio: preset.leftRatio, preset: key });
          }
        });
      })(els.presetBtns[i]);
    }

    const sliderList = [els.sliderEW, els.sliderNS, els.sliderLeft];
    for (let i = 0; i < sliderList.length; i++) {
      const s = sliderList[i];
      if (!s) continue;
      s.addEventListener('input', readSlidersAndNotify);
      s.addEventListener('change', readSlidersAndNotify);
    }

    // ------------------------------------------------------------------------
    // Control Synchronization
    // ------------------------------------------------------------------------
    function syncHeaderControls(state) {
      if (!state || typeof state !== 'object') return;

      if (state.mode === 'fixed' || state.mode === 'adaptive') {
        const isAdaptive = state.mode === 'adaptive';
        if (els.btnModeFixed) {
          els.btnModeFixed.classList.toggle('is-active', !isAdaptive);
          els.btnModeFixed.setAttribute('aria-pressed', String(!isAdaptive));
        }
        if (els.btnModeAdaptive) {
          els.btnModeAdaptive.classList.toggle('is-active', isAdaptive);
          els.btnModeAdaptive.setAttribute('aria-pressed', String(isAdaptive));
        }
      }

      if (typeof state.manualOverride === 'boolean' && els.badgeManual) {
        els.badgeManual.hidden = !state.manualOverride;
      }

      if (typeof state.speed === 'number' && isFinite(state.speed)) {
        for (let i = 0; i < els.speedBtns.length; i++) {
          const btn = els.speedBtns[i];
          const val = parseFloat(btn.getAttribute('data-speed'));
          btn.classList.toggle('is-active', Math.abs(val - state.speed) < 0.01);
        }
      }

      if (typeof state.paused === 'boolean' && els.btnPause) {
        els.btnPause.classList.toggle('is-paused', state.paused);
        setText(els.btnPauseLabel || els.btnPause, state.paused ? '继续' : '暂停');
      }

      if (typeof state.showSensors === 'boolean' && els.toggleSensors) {
        if (els.toggleSensors.checked !== state.showSensors) {
          els.toggleSensors.checked = state.showSensors;
        }
      }
    }

    function syncControls(appState) {
      if (!appState || typeof appState !== 'object') return;

      syncHeaderControls(appState);

      const flow = appState.flowRates && typeof appState.flowRates === 'object' ? appState.flowRates : appState;
      const hasFlow = flow.ew !== undefined || flow.ns !== undefined || flow.leftRatio !== undefined;

      if (hasFlow) {
        const ew = flow.ew !== undefined ? flow.ew : lastEmittedFlow.ew;
        const ns = flow.ns !== undefined ? flow.ns : lastEmittedFlow.ns;
        const lr = flow.leftRatio !== undefined ? flow.leftRatio : lastEmittedFlow.leftRatio;
        applyFlowToSliders(ew, ns, lr);

        const explicitPreset = appState.activePreset || appState.preset || null;
        const matched = findMatchingPreset(
          toFinite(ew, 1.0),
          toFinite(ns, 1.0),
          toFinite(lr, 0.28) <= 1 ? toFinite(lr, 0.28) : toFinite(lr, 28) / 100
        );
        setActivePresetHighlight(matched || (explicitPreset && PRESETS[explicitPreset] ? explicitPreset : null));
      } else if (appState.activePreset !== undefined || appState.preset !== undefined) {
        const presetKey = appState.activePreset || appState.preset;
        setActivePresetHighlight(presetKey && PRESETS[presetKey] ? presetKey : null);
      }
    }

    // ------------------------------------------------------------------------
    // A/B Comparison Strip Update (Memoized to avoid DOM churn)
    // ------------------------------------------------------------------------
    function updateABCompare(metricsSummary) {
      if (!els.abCompareBox) return;
      const ab = extractComparison(metricsSummary);
      const bothReady = ab.fixed.ready && ab.adaptive.ready;

      if (!bothReady) {
        const fShow = Math.min(5, ab.fixed.duration).toFixed(1);
        const aShow = Math.min(5, ab.adaptive.duration).toFixed(1);
        const hasAny = ab.fixed.duration >= 0.5 || ab.adaptive.duration >= 0.5;
        const key = 'pending|' + fShow + '|' + aShow + '|' + (hasAny ? '1' : '0');
        if (key === lastABRenderKey) return;
        lastABRenderKey = key;

        els.abCompareBox.className = 'ab-compare-box is-pending';
        if (hasAny) {
          els.abCompareBox.innerHTML =
            '<span class="ab-hint">切换固定/智能模式运行 5 秒以上即可查看 A/B 量化对比</span>' +
            '<div class="ab-progress tabular-nums">' +
            '<span class="ab-progress-fixed">固定 ' + fShow + '/5s</span>' +
            '<span>·</span>' +
            '<span class="ab-progress-adaptive">智能 ' + aShow + '/5s</span>' +
            '</div>';
        } else {
          els.abCompareBox.innerHTML =
            '<span class="ab-hint">切换固定/智能模式运行 5 秒以上即可查看 A/B 量化对比</span>';
        }
        return;
      }

      const fr = Math.round(ab.fixed.ratePerMin);
      const ar = Math.round(ab.adaptive.ratePerMin);
      const fw = ab.fixed.avgWait.toFixed(1);
      const aw = ab.adaptive.avgWait.toFixed(1);
      const rBadge = formatGainBadge('通行', ab.fixed.ratePerMin, ab.adaptive.ratePerMin);
      const wBadge = formatReductionBadge('等待', ab.fixed.avgWait, ab.adaptive.avgWait);

      const key = 'ready|' + fr + '|' + ar + '|' + fw + '|' + aw + '|' + rBadge.text + '|' + wBadge.text;
      if (key === lastABRenderKey) return;
      lastABRenderKey = key;

      els.abCompareBox.className = 'ab-compare-box is-ready';
      els.abCompareBox.innerHTML =
        '<div class="ab-top-row">' +
        '  <span class="ab-title">固定→智能 A/B 对比</span>' +
        '  <div class="ab-badges">' +
        '    <span class="ab-delta-badge ' + wBadge.cls + '">' + wBadge.text + '</span>' +
        '    <span class="ab-delta-badge ' + rBadge.cls + '">' + rBadge.text + '</span>' +
        '  </div>' +
        '</div>' +
        '<div class="ab-metrics-row tabular-nums">' +
        '  <div class="ab-metric-item">' +
        '    <span class="ab-metric-label">平均等待</span>' +
        '    <span class="ab-metric-vals"><span class="ab-val-fixed">' + fw + 's</span><span class="ab-arrow">→</span><span class="ab-val-adaptive">' + aw + 's</span></span>' +
        '  </div>' +
        '  <div class="ab-metric-item">' +
        '    <span class="ab-metric-label">通行效率</span>' +
        '    <span class="ab-metric-vals"><span class="ab-val-fixed">' + fr + '</span><span class="ab-arrow">→</span><span class="ab-val-adaptive">' + ar + '/分</span></span>' +
        '  </div>' +
        '</div>';
    }

    // ------------------------------------------------------------------------
    // Frame Update (KPIs, Clock, AI Banner, 4 Phase Cards, Chart, A/B Box)
    // ------------------------------------------------------------------------
    function update(simStats, signalSnapshot, phaseDemand, metricsSummary, appState) {
      const stats = simStats && typeof simStats === 'object' ? simStats : {};
      const snap = signalSnapshot && typeof signalSnapshot === 'object' ? signalSnapshot : {};
      const summary = metricsSummary && typeof metricsSummary === 'object' ? metricsSummary : null;

      // 1. Header clock & live control states
      const simTime = toFinite(stats.simTime, summary ? toFinite(summary.simTime, 0) : 0);
      setText(els.simClock, formatClock(simTime));

      if (appState) {
        syncHeaderControls(appState);
      } else if (snap.mode) {
        syncHeaderControls({ mode: snap.mode });
      }

      if (els.badgeManual) {
        const isManual = Boolean(snap.manualOverride || (appState && appState.manualOverride));
        els.badgeManual.hidden = !isManual;
      }

      // 2. KPI 3-Card Row
      const throughput = Math.max(0, Math.round(toFinite(stats.throughput, 0)));
      const flowRate = summary && isFinite(summary.throughputPerMin)
        ? Math.max(0, summary.throughputPerMin)
        : (simTime >= 1 ? (throughput / simTime) * 60 : 0);

      setText(els.kpiThroughput, String(throughput));
      setText(els.kpiFlowRate, flowRate.toFixed(1) + ' 辆/分');

      const currentQueue = Math.max(0, Math.round(toFinite(stats.currentQueue, 0)));
      setText(els.kpiQueue, String(currentQueue));
      if (els.kpiQueueBadge) {
        const cong = resolveCongestion(currentQueue, summary);
        setText(els.kpiQueueBadge, cong.label);
        const targetClass = 'status-pill ' + cong.cls;
        if (els.kpiQueueBadge.className !== targetClass) {
          els.kpiQueueBadge.className = targetClass;
        }
      }

      const avgWait = Math.max(0, toFinite(stats.avgWaitTime, 0));
      setText(els.kpiAvgWait, avgWait.toFixed(1) + 's');

      const skipped = Math.max(0, Math.round(toFinite(snap.skippedCount, 0)));
      setText(els.kpiSkipped, 'AI 跳过空相位 ' + skipped + ' 次');

      // 3. Chart Peak/Avg readout, Canvas Chart, and A/B Box
      let peakQ = currentQueue;
      let avgWindowQ = currentQueue;
      if (summary) {
        peakQ = Math.max(0, toFinite(summary.peakQueue, currentQueue));
        avgWindowQ = Math.max(0, toFinite(summary.avgWindowQueue, toFinite(summary.avgQueue, currentQueue)));
      }
      setText(els.chartPeakAvg, '峰值 ' + Math.round(peakQ) + ' · 均值 ' + avgWindowQ.toFixed(1));

      if (els.queueChart && global.TrafficMetrics && typeof global.TrafficMetrics.renderQueueChart === 'function') {
        global.TrafficMetrics.renderQueueChart(els.queueChart, summary);
      }

      updateABCompare(summary);

      // 4. AI Decision Banner
      if (els.aiDecisionBanner) {
        let stateClass = 'state-fixed';
        if (snap.subState === 'allRed' || snap.isClearing) {
          stateClass = 'state-clearing';
        } else if (snap.manualOverride) {
          stateClass = 'state-manual';
        } else if (snap.mode === 'adaptive') {
          stateClass = 'state-adaptive';
        }
        const bannerCls = 'ai-banner ' + stateClass;
        if (els.aiDecisionBanner.className !== bannerCls) {
          els.aiDecisionBanner.className = bannerCls;
        }
      }
      if (typeof snap.aiDecision === 'string' && snap.aiDecision.length > 0) {
        setText(els.aiDecisionText, snap.aiDecision);
      }

      // 5. 2x2 Interactive Phase Buttons
      const phaseStates = Array.isArray(snap.phaseStates) ? snap.phaseStates : [];
      const demands = Array.isArray(phaseDemand) ? phaseDemand : [];
      const isClearing = snap.subState === 'allRed' || Boolean(snap.isClearing);
      const isTransitioning = snap.subState === 'yellow' || isClearing;

      for (let p = 0; p < 4; p++) {
        const btn = els.phaseBtns[p];
        const timerEl = els.phaseTimers[p];
        const queueEl = els.phaseQueues[p];
        const ambEl = els.phaseAmbTags[p];
        if (!btn) continue;

        const ps = phaseStates[p] || { phaseId: p, color: 'red', countdown: null, isActive: p === snap.activePhaseId };
        const dm = demands[p] || null;
        const q = dm ? Math.max(0, Math.round(toFinite(dm.queue, 0))) : 0;
        const hasAmb = Boolean(dm && dm.hasAmbulance);

        const isActive = Boolean(ps.isActive);
        const isPhaseClearing = isActive && isClearing;
        const isNext = isTransitioning && p === snap.nextPhaseId && p !== snap.activePhaseId;

        let colorCls = 'is-red';
        if (isPhaseClearing) {
          colorCls = 'is-clearing';
        } else if (ps.color === 'green') {
          colorCls = 'is-green';
        } else if (ps.color === 'yellow') {
          colorCls = 'is-yellow';
        }

        const btnClass =
          'phase-btn ' +
          colorCls +
          (isActive ? ' is-active' : '') +
          (isNext ? ' is-next' : '') +
          (q > 0 ? ' has-queue' : '') +
          (q >= 4 ? ' heavy-queue' : '');

        if (btn.className !== btnClass) {
          btn.className = btnClass;
        }

        let timerText = '--';
        if (isPhaseClearing) {
          const rem = toFinite(snap.timer, 0);
          timerText = rem > 0.05 ? '清空 ' + rem.toFixed(1) + 's' : '清空中';
        } else if (ps.countdown !== null && ps.countdown !== undefined && isFinite(ps.countdown)) {
          timerText = isActive ? ps.countdown.toFixed(1) + 's' : Math.ceil(ps.countdown) + 's';
        }
        setText(timerEl, timerText);
        setText(queueEl, '排队 ' + q + ' 辆');

        if (ambEl) {
          ambEl.hidden = !hasAmb;
        }
      }
    }

    return {
      update: update,
      syncControls: syncControls
    };
  }

  global.TrafficUI = {
    PRESETS: PRESETS,
    createUI: createUI
  };
})(window);
