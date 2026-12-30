/**
 * Reusable Hardware UI & Display Components
 * 1. TR808.createRotaryKnob(container, config)
 * 2. TR808.createOledScope(canvas, engine, options)
 *
 * Pure native JS + SVG DOM + Canvas 2D APIs with zero external dependencies.
 */
(function () {
  const MIN_ANGLE_DEG = -135;
  const MAX_ANGLE_DEG = 135;
  const SWEEP_DEG = MAX_ANGLE_DEG - MIN_ANGLE_DEG;
  const FULL_DRAG_PX = 140;
  const FINE_DRAG_MULTIPLIER = 4;

  const ARC_CX = 50;
  const ARC_CY = 50;
  const ARC_R = 40;
  const TICK_INNER_R = 45.2;
  const TICK_OUTER_R = 48.2;

  const OLED_THEMES = {
    green: {
      bg: '#050c08',
      vignette: 'rgba(0, 0, 0, 0.42)',
      grid: 'rgba(69, 242, 152, 0.11)',
      axis: 'rgba(69, 242, 152, 0.24)',
      barBottom: '#127a48',
      barTop: '#45f298',
      barIdle: 'rgba(69, 242, 152, 0.14)',
      peakCap: '#b8ffda',
      wave: '#62ffac',
      waveGlow: 'rgba(69, 242, 152, 0.36)',
      waveCore: 'rgba(224, 255, 238, 0.92)',
      text: 'rgba(130, 248, 185, 0.62)',
      textDim: 'rgba(69, 242, 152, 0.38)',
      dot: '#45f298',
      bloom: 'rgba(69, 242, 152, 0.06)',
    },
    amber: {
      bg: '#0d0803',
      vignette: 'rgba(0, 0, 0, 0.46)',
      grid: 'rgba(255, 179, 44, 0.12)',
      axis: 'rgba(255, 179, 44, 0.26)',
      barBottom: '#8c4706',
      barTop: '#ffb32c',
      barIdle: 'rgba(255, 179, 44, 0.15)',
      peakCap: '#ffe7a6',
      wave: '#ffc44d',
      waveGlow: 'rgba(255, 179, 44, 0.36)',
      waveCore: 'rgba(255, 246, 214, 0.92)',
      text: 'rgba(255, 206, 110, 0.66)',
      textDim: 'rgba(255, 179, 44, 0.4)',
      dot: '#ffb32c',
      bloom: 'rgba(255, 179, 44, 0.07)',
    },
  };

  let knobUidCounter = 0;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function isFiniteNum(value) {
    return typeof value === 'number' && Number.isFinite(value);
  }

  function decimalsForStep(step) {
    if (!isFiniteNum(step) || step <= 0 || step >= 1) return 0;
    const str = String(step);
    const expIdx = str.indexOf('e-');
    if (expIdx >= 0) {
      const mantissa = str.slice(0, expIdx);
      const exp = Number(str.slice(expIdx + 2));
      const dot = mantissa.indexOf('.');
      const fracLen = dot >= 0 ? mantissa.length - dot - 1 : 0;
      return Math.min(6, exp + fracLen);
    }
    const dot = str.indexOf('.');
    return dot >= 0 ? Math.min(6, str.length - dot - 1) : 0;
  }

  function polarToCartesian(cx, cy, r, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  }

  function describeArc(cx, cy, r, startAngle, endAngle) {
    const span = endAngle - startAngle;
    if (span <= 0.05) return '';
    const clampedEnd = Math.min(endAngle, startAngle + 359.95);
    const start = polarToCartesian(cx, cy, r, startAngle);
    const end = polarToCartesian(cx, cy, r, clampedEnd);
    const largeArcFlag = clampedEnd - startAngle > 180 ? 1 : 0;
    return (
      'M ' +
      start.x.toFixed(2) +
      ' ' +
      start.y.toFixed(2) +
      ' A ' +
      r +
      ' ' +
      r +
      ' 0 ' +
      largeArcFlag +
      ' 1 ' +
      end.x.toFixed(2) +
      ' ' +
      end.y.toFixed(2)
    );
  }

  function buildTickMarkup() {
    const parts = [];
    const totalTicks = 11;
    for (let i = 0; i < totalTicks; i++) {
      const frac = i / (totalTicks - 1);
      const angle = MIN_ANGLE_DEG + frac * SWEEP_DEG;
      const isMajor = i === 0 || i === 5 || i === 10;
      const inner = isMajor ? TICK_INNER_R - 0.8 : TICK_INNER_R + 0.5;
      const outer = isMajor ? TICK_OUTER_R + 0.3 : TICK_OUTER_R - 0.3;
      const p1 = polarToCartesian(ARC_CX, ARC_CY, inner, angle);
      const p2 = polarToCartesian(ARC_CX, ARC_CY, outer, angle);
      parts.push(
        '<line x1="' +
          p1.x.toFixed(2) +
          '" y1="' +
          p1.y.toFixed(2) +
          '" x2="' +
          p2.x.toFixed(2) +
          '" y2="' +
          p2.y.toFixed(2) +
          '" stroke="' +
          (isMajor ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.16)') +
          '" stroke-width="' +
          (isMajor ? '1.6' : '1.1') +
          '" stroke-linecap="round" />'
      );
    }
    return parts.join('');
  }

  function escapeAttr(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // =========================================================================
  // 1. TR808.createRotaryKnob(container, config)
  // =========================================================================
  TR808.createRotaryKnob = function createRotaryKnob(container, config) {
    const cfg = config || {};
    const uid = ++knobUidCounter;
    const label = cfg.label != null ? String(cfg.label) : '';
    const min = isFiniteNum(cfg.min) ? cfg.min : 0;
    const rawMax = isFiniteNum(cfg.max) ? cfg.max : 1;
    const max = rawMax > min ? rawMax : min + 1;
    const range = max - min;
    const step = isFiniteNum(cfg.step) && cfg.step > 0 ? cfg.step : 0.01;
    const decimals = decimalsForStep(step);
    const useLog = cfg.curve === 'log' && min > 0 && max > min;
    const size = isFiniteNum(cfg.size) && cfg.size > 0 ? cfg.size : 46;
    const accentColor = cfg.accentColor ? String(cfg.accentColor) : '#ff7a2b';
    const unit = cfg.unit != null ? String(cfg.unit) : '';
    const formatFn = typeof cfg.format === 'function' ? cfg.format : null;
    const ariaLabel = cfg.ariaLabel != null ? String(cfg.ariaLabel) : label || 'Knob';
    const onChange = typeof cfg.onChange === 'function' ? cfg.onChange : null;

    const logRatio = useLog ? Math.log(max / min) : 1;
    const fineStepCount = range / step;

    function quantize(val) {
      const clamped = clamp(val, min, max);
      const snapped = min + Math.round((clamped - min) / step) * step;
      const fixed = Number(snapped.toFixed(decimals));
      const clean = Object.is(fixed, -0) ? 0 : fixed;
      return clamp(clean, min, max);
    }

    function valueToNorm(val) {
      const c = clamp(val, min, max);
      if (useLog) {
        return clamp(Math.log(c / min) / logRatio, 0, 1);
      }
      return clamp((c - min) / range, 0, 1);
    }

    function normToValue(norm) {
      const n = clamp(norm, 0, 1);
      if (useLog) {
        return min * Math.pow(max / min, n);
      }
      return min + n * range;
    }

    function formatValue(val) {
      if (formatFn) {
        return String(formatFn(val));
      }
      const numStr = decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
      return unit ? numStr + unit : numStr;
    }

    const initialRaw = isFiniteNum(cfg.value) ? cfg.value : min;
    let currentValue = quantize(initialRaw);
    const defaultValue = isFiniteNum(cfg.defaultValue) ? quantize(cfg.defaultValue) : currentValue;

    // Build DOM
    const el = document.createElement('div');
    el.className = 'knob-unit';
    el.style.setProperty('--knob-accent', accentColor);
    el.style.setProperty('--knob-size', size + 'px');

    const dial = document.createElement('div');
    dial.className = 'knob-dial';
    dial.setAttribute('role', 'slider');
    dial.setAttribute('tabindex', '0');
    dial.setAttribute('aria-label', ariaLabel);
    dial.setAttribute('aria-valuemin', String(min));
    dial.setAttribute('aria-valuemax', String(max));
    dial.style.width = size + 'px';
    dial.style.height = size + 'px';
    dial.style.touchAction = 'none';

    const capGradId = 'tr808-kcap-' + uid;
    const rimGradId = 'tr808-krim-' + uid;
    const trackPathD = describeArc(ARC_CX, ARC_CY, ARC_R, MIN_ANGLE_DEG, MAX_ANGLE_DEG);
    const safeAccent = escapeAttr(accentColor);

    dial.innerHTML =
      '<svg class="knob-svg" viewBox="0 0 100 100" width="' +
      size +
      '" height="' +
      size +
      '" aria-hidden="true">' +
      '<defs>' +
      '<radialGradient id="' +
      capGradId +
      '" cx="36%" cy="28%" r="72%">' +
      '<stop offset="0%" stop-color="#565b64" />' +
      '<stop offset="48%" stop-color="#2c3037" />' +
      '<stop offset="100%" stop-color="#15171b" />' +
      '</radialGradient>' +
      '<linearGradient id="' +
      rimGradId +
      '" x1="0%" y1="0%" x2="0%" y2="100%">' +
      '<stop offset="0%" stop-color="rgba(255,255,255,0.28)" />' +
      '<stop offset="100%" stop-color="rgba(0,0,0,0.65)" />' +
      '</linearGradient>' +
      '</defs>' +
      buildTickMarkup() +
      '<path class="knob-track-bg" d="' +
      trackPathD +
      '" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="5.2" stroke-linecap="round" />' +
      '<path class="knob-track-glow" d="" fill="none" stroke="' +
      safeAccent +
      '" stroke-opacity="0.28" stroke-width="8.8" stroke-linecap="round" />' +
      '<path class="knob-track-val" d="" fill="none" stroke="' +
      safeAccent +
      '" stroke-width="5.2" stroke-linecap="round" />' +
      '<circle cx="50" cy="50" r="32.5" fill="#0d0e11" stroke="rgba(255,255,255,0.06)" stroke-width="1" />' +
      '<circle class="knob-cap" cx="50" cy="50" r="28.5" fill="url(#' +
      capGradId +
      ')" stroke="url(#' +
      rimGradId +
      ')" stroke-width="1.5" />' +
      '<circle cx="50" cy="50" r="21.5" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="0.9" stroke-dasharray="2.3 2.1" />' +
      '<g class="knob-indicator" transform="rotate(0 50 50)">' +
      '<line x1="50" y1="24.5" x2="50" y2="39.5" stroke="' +
      safeAccent +
      '" stroke-opacity="0.34" stroke-width="5.8" stroke-linecap="round" />' +
      '<line x1="50" y1="24.5" x2="50" y2="39.5" stroke="' +
      safeAccent +
      '" stroke-width="3.2" stroke-linecap="round" />' +
      '<line x1="50" y1="24.8" x2="50" y2="31.5" stroke="rgba(255,255,255,0.72)" stroke-width="1.2" stroke-linecap="round" />' +
      '</g>' +
      '</svg>';

    const glowArcEl = dial.querySelector('.knob-track-glow');
    const valArcEl = dial.querySelector('.knob-track-val');
    const indicatorEl = dial.querySelector('.knob-indicator');

    const labelEl = document.createElement('span');
    labelEl.className = 'knob-label';
    labelEl.textContent = label;

    const valueEl = document.createElement('span');
    valueEl.className = 'knob-value';

    el.appendChild(dial);
    if (label) {
      el.appendChild(labelEl);
    }
    el.appendChild(valueEl);

    if (container && typeof container.appendChild === 'function') {
      container.appendChild(el);
    }

    function render() {
      const norm = valueToNorm(currentValue);
      const angle = MIN_ANGLE_DEG + norm * SWEEP_DEG;
      const arcD = norm > 0.001 ? describeArc(ARC_CX, ARC_CY, ARC_R, MIN_ANGLE_DEG, angle) : '';

      if (glowArcEl) {
        glowArcEl.setAttribute('d', arcD);
        glowArcEl.style.opacity = arcD ? '1' : '0';
      }
      if (valArcEl) {
        valArcEl.setAttribute('d', arcD);
        valArcEl.style.opacity = arcD ? '1' : '0';
      }
      if (indicatorEl) {
        indicatorEl.setAttribute('transform', 'rotate(' + angle.toFixed(2) + ' 50 50)');
      }

      const text = formatValue(currentValue);
      valueEl.textContent = text;
      dial.setAttribute('aria-valuenow', String(currentValue));
      dial.setAttribute('aria-valuetext', text);
    }

    function setValue(nextRaw, silent) {
      const next = isFiniteNum(Number(nextRaw)) ? quantize(Number(nextRaw)) : currentValue;
      const changed = next !== currentValue;
      currentValue = next;
      render();
      if (!silent && changed && onChange) {
        onChange(currentValue);
      }
      return currentValue;
    }

    function stepByNorm(deltaNorm) {
      const curNorm = valueToNorm(currentValue);
      const targetNorm = clamp(curNorm + deltaNorm, 0, 1);
      let next = quantize(normToValue(targetNorm));
      if (next === currentValue && deltaNorm !== 0) {
        const dir = deltaNorm > 0 ? 1 : -1;
        next = quantize(currentValue + dir * step);
      }
      setValue(next, false);
    }

    // Pointer drag handling (with setPointerCapture + window listener fallback)
    let isDragging = false;
    let activePointerId = null;
    let lastY = 0;
    let dragNorm = valueToNorm(currentValue);

    function detachDragListeners() {
      if (typeof window !== 'undefined') {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        window.removeEventListener('blur', onDragAbort);
      }
    }

    function endDrag() {
      if (!isDragging) return;
      isDragging = false;
      el.classList.remove('is-dragging');
      if (activePointerId !== null && typeof dial.releasePointerCapture === 'function') {
        try {
          if (!dial.hasPointerCapture || dial.hasPointerCapture(activePointerId)) {
            dial.releasePointerCapture(activePointerId);
          }
        } catch (_err) {
          // Ignore synthetic or already-released pointer captures
        }
      }
      activePointerId = null;
      detachDragListeners();
    }

    function onDragAbort() {
      endDrag();
    }

    function onPointerMove(e) {
      if (!isDragging) return;
      if (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) {
        return;
      }
      const deltaY = lastY - e.clientY;
      lastY = e.clientY;
      if (deltaY === 0) return;
      const travelPx = e.shiftKey ? FULL_DRAG_PX * FINE_DRAG_MULTIPLIER : FULL_DRAG_PX;
      dragNorm = clamp(dragNorm + deltaY / travelPx, 0, 1);
      setValue(normToValue(dragNorm), false);
    }

    function onPointerUp(e) {
      if (!isDragging) return;
      if (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) {
        return;
      }
      endDrag();
    }

    function onPointerDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      if (typeof dial.focus === 'function') {
        try {
          dial.focus({ preventScroll: true });
        } catch (_err) {
          dial.focus();
        }
      }
      isDragging = true;
      activePointerId = e.pointerId !== undefined ? e.pointerId : null;
      lastY = e.clientY;
      dragNorm = valueToNorm(currentValue);
      el.classList.add('is-dragging');

      if (activePointerId !== null && typeof dial.setPointerCapture === 'function') {
        try {
          dial.setPointerCapture(activePointerId);
        } catch (_err) {
          // Rely on window listeners fallback
        }
      }
      if (typeof window !== 'undefined') {
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
        window.addEventListener('blur', onDragAbort);
      }
    }

    function onWheel(e) {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY !== 0 ? e.deltaY : e.deltaX;
      if (!delta) return;
      const dir = delta < 0 ? 1 : -1;
      const incNorm = e.shiftKey ? 0.008 : 0.032;
      stepByNorm(dir * incNorm);
    }

    function onDoubleClick(e) {
      e.preventDefault();
      setValue(defaultValue, false);
    }

    function onKeyDown(e) {
      const key = e.key;
      if (key === 'ArrowUp' || key === 'ArrowRight') {
        e.preventDefault();
        if (fineStepCount > 200 || useLog) {
          stepByNorm(e.shiftKey ? 0.006 : 0.025);
        } else {
          setValue(currentValue + step, false);
        }
      } else if (key === 'ArrowDown' || key === 'ArrowLeft') {
        e.preventDefault();
        if (fineStepCount > 200 || useLog) {
          stepByNorm(e.shiftKey ? -0.006 : -0.025);
        } else {
          setValue(currentValue - step, false);
        }
      } else if (key === 'PageUp') {
        e.preventDefault();
        stepByNorm(0.1);
      } else if (key === 'PageDown') {
        e.preventDefault();
        stepByNorm(-0.1);
      } else if (key === 'Home') {
        e.preventDefault();
        setValue(min, false);
      } else if (key === 'End') {
        e.preventDefault();
        setValue(max, false);
      }
    }

    dial.addEventListener('pointerdown', onPointerDown);
    dial.addEventListener('wheel', onWheel, { passive: false });
    dial.addEventListener('dblclick', onDoubleClick);
    dial.addEventListener('keydown', onKeyDown);

    render();

    function destroy() {
      endDrag();
      dial.removeEventListener('pointerdown', onPointerDown);
      dial.removeEventListener('wheel', onWheel);
      dial.removeEventListener('dblclick', onDoubleClick);
      dial.removeEventListener('keydown', onKeyDown);
      if (el.parentNode) {
        el.parentNode.removeChild(el);
      }
    }

    return {
      el,
      getValue: () => currentValue,
      setValue,
      destroy,
    };
  };

  // =========================================================================
  // 2. TR808.createOledScope(canvas, engine, options)
  // =========================================================================
  TR808.createOledScope = function createOledScope(canvas, engine, options) {
    const opts = options || {};
    const BAR_COUNT = 36;
    const DEFAULT_W = 520;
    const DEFAULT_H = 84;
    const VALID_MODES = { both: true, scope: true, spectrum: true };
    const VALID_THEMES = { green: true, amber: true };

    let mode = VALID_MODES[opts.mode] ? opts.mode : 'both';
    let theme = VALID_THEMES[opts.theme] ? opts.theme : 'green';
    let statusText = opts.statusText != null ? String(opts.statusText) : 'READY';

    let ctx2d = null;
    if (canvas && typeof canvas.getContext === 'function') {
      ctx2d = canvas.getContext('2d');
    }

    let logicalWidth = DEFAULT_W;
    let logicalHeight = DEFAULT_H;
    let pixelRatio = 1;
    let backingW = 0;
    let backingH = 0;

    let rafId = null;
    let isRunning = false;
    let isDestroyed = false;
    let renderedFrames = 0;
    let lastDrawTime = 0;
    let lastFrameTs = 0;
    let rms = 0;
    let peakFreq = 0;

    // Reusable typed arrays (zero per-frame allocations)
    let timeData = null;
    let freqData = null;
    const barLevels = new Float32Array(BAR_COUNT);
    const peakLevels = new Float32Array(BAR_COUNT);
    const peakHoldFrames = new Float32Array(BAR_COUNT);
    let bandMap = null;
    let bandMapSampleRate = 0;
    let bandMapFreqLen = 0;

    // Cached gradients recreated only when dimensions or theme change
    let cachedGradTheme = '';
    let cachedGradH = 0;
    let cachedBarGrad = null;
    let cachedVignette = null;
    let cachedVignetteW = 0;
    let cachedVignetteH = 0;
    let cachedVignetteTheme = '';

    let resizeObserver = null;

    function nowMs() {
      if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
        return performance.now();
      }
      return Date.now();
    }

    function measureLogicalSize() {
      if (!canvas) {
        return { width: DEFAULT_W, height: DEFAULT_H };
      }
      let w = 0;
      let h = 0;
      if (typeof canvas.getBoundingClientRect === 'function') {
        const rect = canvas.getBoundingClientRect();
        if (rect && rect.width > 0 && rect.height > 0) {
          w = Math.round(rect.width);
          h = Math.round(rect.height);
        }
      }
      if (w <= 0) {
        w = canvas.clientWidth || Number(canvas.getAttribute && canvas.getAttribute('width')) || DEFAULT_W;
      }
      if (h <= 0) {
        h = canvas.clientHeight || Number(canvas.getAttribute && canvas.getAttribute('height')) || DEFAULT_H;
      }
      return {
        width: Math.max(1, Math.round(w)),
        height: Math.max(1, Math.round(h)),
      };
    }

    function syncCanvasSize() {
      if (!canvas) return false;
      const size = measureLogicalSize();
      const dprRaw =
        typeof window !== 'undefined' && isFiniteNum(window.devicePixelRatio)
          ? window.devicePixelRatio
          : 1;
      const dpr = clamp(dprRaw, 1, 3);
      const targetW = Math.max(1, Math.round(size.width * dpr));
      const targetH = Math.max(1, Math.round(size.height * dpr));
      const changed = targetW !== backingW || targetH !== backingH || dpr !== pixelRatio;

      logicalWidth = size.width;
      logicalHeight = size.height;
      pixelRatio = dpr;

      if (changed) {
        backingW = targetW;
        backingH = targetH;
        canvas.width = targetW;
        canvas.height = targetH;
        cachedBarGrad = null;
        cachedVignette = null;
      }
      return changed;
    }

    function ensureBuffers(analyser) {
      const fftLen = analyser.fftSize || 2048;
      const freqLen = analyser.frequencyBinCount || Math.floor(fftLen / 2);
      if (!timeData || timeData.length !== fftLen) {
        timeData = new Uint8Array(fftLen);
      }
      if (!freqData || freqData.length !== freqLen) {
        freqData = new Uint8Array(freqLen);
      }
      return freqLen;
    }

    function ensureBandMap(sampleRate, freqLen, fftSize) {
      if (bandMap && bandMapSampleRate === sampleRate && bandMapFreqLen === freqLen) {
        return bandMap;
      }
      const minFreq = 32;
      const maxFreq = Math.min(16000, Math.max(4000, sampleRate * 0.48));
      const map = new Array(BAR_COUNT);
      for (let i = 0; i < BAR_COUNT; i++) {
        const f0 = minFreq * Math.pow(maxFreq / minFreq, i / BAR_COUNT);
        const f1 = minFreq * Math.pow(maxFreq / minFreq, (i + 1) / BAR_COUNT);
        const b0 = clamp(Math.floor((f0 * fftSize) / sampleRate), 1, freqLen - 1);
        const b1 = clamp(Math.ceil((f1 * fftSize) / sampleRate), b0, freqLen - 1);
        map[i] = [b0, b1];
      }
      bandMap = map;
      bandMapSampleRate = sampleRate;
      bandMapFreqLen = freqLen;
      return map;
    }

    function getBarGradient(palette, H) {
      if (!cachedBarGrad || cachedGradTheme !== theme || cachedGradH !== H) {
        const grad = ctx2d.createLinearGradient(0, H - 4, 0, 4);
        grad.addColorStop(0, palette.barBottom);
        grad.addColorStop(1, palette.barTop);
        cachedBarGrad = grad;
        cachedGradTheme = theme;
        cachedGradH = H;
      }
      return cachedBarGrad;
    }

    function getVignette(palette, W, H) {
      if (
        !cachedVignette ||
        cachedVignetteW !== W ||
        cachedVignetteH !== H ||
        cachedVignetteTheme !== theme
      ) {
        const grad = ctx2d.createRadialGradient(
          W * 0.5,
          H * 0.5,
          Math.min(W, H) * 0.25,
          W * 0.5,
          H * 0.5,
          Math.max(W, H) * 0.62
        );
        grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        grad.addColorStop(1, palette.vignette);
        cachedVignette = grad;
        cachedVignetteW = W;
        cachedVignetteH = H;
        cachedVignetteTheme = theme;
      }
      return cachedVignette;
    }

    function drawBackgroundAndGrid(palette, W, H) {
      ctx2d.fillStyle = palette.bg;
      ctx2d.fillRect(0, 0, W, H);

      // Subtle central phosphor bloom
      ctx2d.fillStyle = palette.bloom;
      ctx2d.fillRect(0, 0, W, H);

      // Oscilloscope graticule grid
      ctx2d.strokeStyle = palette.grid;
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      const vDivs = 8;
      for (let i = 1; i < vDivs; i++) {
        const x = Math.floor((W * i) / vDivs) + 0.5;
        ctx2d.moveTo(x, 0);
        ctx2d.lineTo(x, H);
      }
      const hDivs = 4;
      for (let j = 1; j < hDivs; j++) {
        if (j === hDivs / 2) continue;
        const y = Math.floor((H * j) / hDivs) + 0.5;
        ctx2d.moveTo(0, y);
        ctx2d.lineTo(W, y);
      }
      ctx2d.stroke();

      // Center horizontal axis reticle with micro ticks
      if (mode !== 'spectrum') {
        const cy = Math.floor(H * 0.5) + 0.5;
        ctx2d.strokeStyle = palette.axis;
        ctx2d.beginPath();
        ctx2d.setLineDash([3, 3]);
        ctx2d.moveTo(0, cy);
        ctx2d.lineTo(W, cy);
        ctx2d.stroke();
        ctx2d.setLineDash([]);

        ctx2d.beginPath();
        const tickCount = 32;
        for (let t = 1; t < tickCount; t++) {
          const tx = Math.floor((W * t) / tickCount) + 0.5;
          const th = t % 4 === 0 ? 3.5 : 1.5;
          ctx2d.moveTo(tx, cy - th);
          ctx2d.lineTo(tx, cy + th);
        }
        ctx2d.stroke();
      }
    }

    function updateSpectrum(dt, sampleRate, freqLen, fftSize, hasSignal) {
      const map = ensureBandMap(sampleRate, freqLen, fftSize);
      const decayRate = dt * 60;
      for (let i = 0; i < BAR_COUNT; i++) {
        let target = 0;
        if (hasSignal && freqData) {
          const b0 = map[i][0];
          const b1 = map[i][1];
          let sum = 0;
          let maxVal = 0;
          const count = b1 - b0 + 1;
          for (let b = b0; b <= b1; b++) {
            const v = freqData[b];
            sum += v;
            if (v > maxVal) maxVal = v;
          }
          const avg = sum / count;
          const blended = maxVal * 0.65 + avg * 0.35;
          // Gentle musical tilt so highs and sub lows stay visually balanced
          const tilt = 0.88 + (i / BAR_COUNT) * 0.28;
          target = clamp((blended / 255) * tilt, 0, 1);
        }

        const cur = barLevels[i];
        const next = target > cur ? cur + (target - cur) * 0.64 : cur + (target - cur) * Math.min(0.9, 0.22 * decayRate);
        barLevels[i] = next < 0.004 ? 0 : next;

        if (barLevels[i] >= peakLevels[i]) {
          peakLevels[i] = barLevels[i];
          peakHoldFrames[i] = 14;
        } else if (peakHoldFrames[i] > 0) {
          peakHoldFrames[i] -= decayRate;
        } else {
          peakLevels[i] = Math.max(0, peakLevels[i] - dt * 0.55);
        }
      }
    }

    function drawSpectrum(palette, W, H, isBackground, timeSec, isSilent) {
      const padX = 6;
      const topPad = isBackground ? 8 : 5;
      const bottomPad = mode === 'spectrum' ? 12 : 4;
      const usableW = Math.max(1, W - padX * 2);
      const usableH = Math.max(1, H - topPad - bottomPad);
      const slotW = usableW / BAR_COUNT;
      const barW = Math.max(2, Math.floor(slotW - 2.2));
      const barOffset = (slotW - barW) * 0.5;
      const segH = 2.5;
      const segGap = 1.5;
      const pitch = segH + segGap;
      const maxSegs = Math.max(1, Math.floor(usableH / pitch));
      const baseY = H - bottomPad;
      const grad = getBarGradient(palette, H);

      ctx2d.save();
      ctx2d.globalAlpha = isBackground ? 0.44 : 0.94;

      // Subtle idle floor segments so OLED always looks powered-on
      ctx2d.fillStyle = palette.barIdle;
      for (let i = 0; i < BAR_COUNT; i++) {
        const bx = Math.round(padX + i * slotW + barOffset);
        const idleWave = isSilent
          ? 0.5 + 0.5 * Math.sin(timeSec * 1.4 + i * 0.42)
          : 0.25;
        const floorSegs = isSilent && idleWave > 0.68 ? 2 : 1;
        for (let s = 0; s < floorSegs; s++) {
          const sy = baseY - (s + 1) * pitch + segGap;
          ctx2d.fillRect(bx, sy, barW, segH);
        }
      }

      // Active LED-segmented bars
      ctx2d.fillStyle = grad;
      for (let i = 0; i < BAR_COUNT; i++) {
        const level = barLevels[i];
        if (level <= 0.01) continue;
        const segCount = Math.min(maxSegs, Math.ceil(level * maxSegs));
        const bx = Math.round(padX + i * slotW + barOffset);
        for (let s = 0; s < segCount; s++) {
          const sy = baseY - (s + 1) * pitch + segGap;
          ctx2d.fillRect(bx, sy, barW, segH);
        }
      }

      // Falling peak-hold caps
      ctx2d.fillStyle = palette.peakCap;
      if (!isBackground) {
        ctx2d.shadowColor = palette.barTop;
        ctx2d.shadowBlur = 5;
      }
      for (let i = 0; i < BAR_COUNT; i++) {
        const peak = peakLevels[i];
        if (peak <= 0.03) continue;
        const peakSeg = Math.min(maxSegs, Math.ceil(peak * maxSegs));
        const bx = Math.round(padX + i * slotW + barOffset);
        const py = baseY - peakSeg * pitch + segGap - 1;
        ctx2d.fillRect(bx, Math.max(topPad, py), barW, 2);
      }

      ctx2d.shadowBlur = 0;

      // Subtle frequency ticks in dedicated spectrum mode
      if (mode === 'spectrum') {
        ctx2d.globalAlpha = 0.72;
        ctx2d.fillStyle = palette.textDim;
        ctx2d.font = '8px monospace';
        ctx2d.textBaseline = 'bottom';
        ctx2d.textAlign = 'center';
        const labels = [
          { idx: 2, text: '60' },
          { idx: 9, text: '250' },
          { idx: 18, text: '1K' },
          { idx: 26, text: '4K' },
          { idx: 33, text: '12K' },
        ];
        for (let k = 0; k < labels.length; k++) {
          const lx = Math.round(padX + (labels[k].idx + 0.5) * slotW);
          ctx2d.fillText(labels[k].text, lx, H - 1);
        }
      }
      ctx2d.restore();
    }

    function findTriggerOffset(data) {
      const len = data.length;
      const searchEnd = Math.floor(len * 0.5);
      // Hysteresis pass: locks solidly onto rising zero-crossings even with harmonics
      let armed = false;
      for (let i = 1; i < searchEnd; i++) {
        const prev = data[i - 1];
        const cur = data[i];
        if (!armed && prev <= 122) {
          armed = true;
        } else if (armed && prev < 128 && cur >= 128) {
          return i;
        }
      }
      // Fallback pass: any clean rising zero-crossing
      for (let i = 1; i < searchEnd; i++) {
        if (data[i - 1] < 128 && data[i] >= 128) {
          return i;
        }
      }
      return 0;
    }

    function drawWaveform(palette, W, H, timeSec, isSilent) {
      const padX = 2;
      const usableW = Math.max(1, W - padX * 2);
      const cy = H * 0.5;
      const amp = Math.max(4, (H * 0.5 - 6) * 0.92);
      const pointCount = Math.min(Math.max(96, Math.floor(usableW)), 360);

      function tracePath() {
        ctx2d.beginPath();
        if (isSilent || !timeData) {
          // Alive low-amplitude breathing phosphor baseline
          const breatheAmp = 1.6 + 1.0 * Math.sin(timeSec * 1.45);
          for (let i = 0; i <= pointCount; i++) {
            const nx = i / pointCount;
            const x = padX + nx * usableW;
            const env = Math.sin(nx * Math.PI);
            const ripple =
              Math.sin(nx * Math.PI * 4 - timeSec * 2.1) * 0.62 +
              Math.sin(nx * Math.PI * 9 + timeSec * 1.3) * 0.22 +
              Math.sin(nx * Math.PI * 2 - timeSec * 0.9) * 0.16;
            const y = cy + ripple * breatheAmp * env;
            if (i === 0) ctx2d.moveTo(x, y);
            else ctx2d.lineTo(x, y);
          }
          return;
        }

        const trigger = findTriggerOffset(timeData);
        const remaining = timeData.length - trigger;
        const windowLen = Math.max(64, Math.min(remaining, 1024));
        const maxIdx = trigger + windowLen - 1;

        for (let i = 0; i <= pointCount; i++) {
          const frac = i / pointCount;
          const exactIdx = trigger + frac * (windowLen - 1);
          const idx0 = Math.floor(exactIdx);
          const idx1 = Math.min(maxIdx, idx0 + 1);
          const mix = exactIdx - idx0;
          const sample = timeData[idx0] * (1 - mix) + timeData[idx1] * mix;
          const norm = (sample - 128) / 128;
          const x = padX + frac * usableW;
          const y = cy - norm * amp;
          if (i === 0) ctx2d.moveTo(x, y);
          else ctx2d.lineTo(x, y);
        }
      }

      ctx2d.save();
      ctx2d.lineJoin = 'round';
      ctx2d.lineCap = 'round';

      // Pass 1: wide subtle phosphor halo
      tracePath();
      ctx2d.strokeStyle = palette.waveGlow;
      ctx2d.lineWidth = isSilent ? 3.2 : 4.6;
      ctx2d.shadowColor = palette.wave;
      ctx2d.shadowBlur = isSilent ? 6 : 10;
      ctx2d.globalAlpha = isSilent ? 0.24 : 0.36;
      ctx2d.stroke();

      // Pass 2: crisp glowing phosphor trace
      tracePath();
      ctx2d.strokeStyle = palette.wave;
      ctx2d.lineWidth = isSilent ? 1.35 : 2.0;
      ctx2d.shadowColor = palette.wave;
      ctx2d.shadowBlur = isSilent ? 5 : 8;
      ctx2d.globalAlpha = isSilent ? 0.62 : 0.96;
      ctx2d.stroke();

      // Pass 3: crisp white-tinted inner core
      tracePath();
      ctx2d.strokeStyle = palette.waveCore;
      ctx2d.lineWidth = isSilent ? 0.55 : 0.85;
      ctx2d.shadowBlur = 0;
      ctx2d.globalAlpha = isSilent ? 0.38 : 0.82;
      ctx2d.stroke();

      ctx2d.restore();
    }

    function drawScanlinesAndGlass(palette, W, H) {
      // Subtle horizontal OLED scanlines
      ctx2d.fillStyle = 'rgba(0, 0, 0, 0.14)';
      for (let y = 0; y < H; y += 3) {
        ctx2d.fillRect(0, y, W, 1);
      }
      // Subtle glass vignette
      ctx2d.fillStyle = getVignette(palette, W, H);
      ctx2d.fillRect(0, 0, W, H);
    }

    function drawStatusIndicator(palette, W, H, isSilent, timeSec) {
      if (!statusText || mode === 'spectrum') return;
      ctx2d.save();
      ctx2d.font = 'bold 8.5px monospace';
      ctx2d.textAlign = 'right';
      ctx2d.textBaseline = 'bottom';
      const label = statusText.toUpperCase();
      const rightX = W - 6;
      const bottomY = H - 4;
      const textWidth = ctx2d.measureText ? ctx2d.measureText(label).width : label.length * 5.2;

      // Tiny breathing LED dot beside micro status label
      const pulse = isSilent ? 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(timeSec * 3.0)) : 0.92;
      ctx2d.fillStyle = palette.dot;
      ctx2d.globalAlpha = pulse;
      ctx2d.beginPath();
      ctx2d.arc(rightX - textWidth - 6, bottomY - 4, 2, 0, Math.PI * 2);
      ctx2d.fill();

      ctx2d.globalAlpha = isSilent ? 0.72 : 0.5;
      ctx2d.fillStyle = palette.text;
      ctx2d.fillText(label, rightX, bottomY);
      ctx2d.restore();
    }

    function renderFrame() {
      if (isDestroyed || !ctx2d) return;

      syncCanvasSize();
      const W = logicalWidth;
      const H = logicalHeight;
      const now = nowMs();
      const rawDt = lastFrameTs > 0 ? (now - lastFrameTs) / 1000 : 1 / 60;
      const dt = rawDt > 0.002 && rawDt <= 0.12 ? rawDt : 1 / 60;
      lastFrameTs = now;
      const timeSec = now / 1000;

      ctx2d.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

      const palette = OLED_THEMES[theme] || OLED_THEMES.green;
      const analyser =
        engine && typeof engine.getAnalyser === 'function' ? engine.getAnalyser() : null;

      let sampleRate = 44100;
      let fftSize = 2048;
      let freqLen = 1024;
      let maxFreqVal = 0;
      let frameRms = 0;
      let framePeakFreq = 0;
      let hasSignal = false;

      if (analyser && typeof analyser.getByteTimeDomainData === 'function') {
        freqLen = ensureBuffers(analyser);
        fftSize = analyser.fftSize || timeData.length || 2048;
        if (analyser.context && isFiniteNum(analyser.context.sampleRate)) {
          sampleRate = analyser.context.sampleRate;
        } else if (engine && typeof engine.getContext === 'function') {
          const audioCtx = engine.getContext();
          if (audioCtx && isFiniteNum(audioCtx.sampleRate)) {
            sampleRate = audioCtx.sampleRate;
          }
        }

        analyser.getByteTimeDomainData(timeData);
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const norm = (timeData[i] - 128) / 128;
          sumSq += norm * norm;
        }
        frameRms = Math.sqrt(sumSq / timeData.length);

        if (typeof analyser.getByteFrequencyData === 'function') {
          analyser.getByteFrequencyData(freqData);
          let maxBin = 0;
          for (let i = 1; i < freqData.length; i++) {
            const v = freqData[i];
            if (v > maxFreqVal) {
              maxFreqVal = v;
              maxBin = i;
            }
          }
          if (maxFreqVal > 0) {
            framePeakFreq = Math.round((maxBin * sampleRate) / fftSize);
          }
        }

        hasSignal = frameRms >= 0.004 || maxFreqVal >= 6;
      }

      const isSilent = !hasSignal;
      rms = hasSignal ? Number(frameRms.toFixed(5)) : 0;
      peakFreq = hasSignal ? framePeakFreq : 0;

      updateSpectrum(dt, sampleRate, freqLen, fftSize, hasSignal);

      drawBackgroundAndGrid(palette, W, H);
      if (mode === 'both') {
        drawSpectrum(palette, W, H, true, timeSec, isSilent);
        drawWaveform(palette, W, H, timeSec, isSilent);
      } else if (mode === 'spectrum') {
        drawSpectrum(palette, W, H, false, timeSec, isSilent);
      } else {
        drawWaveform(palette, W, H, timeSec, isSilent);
      }
      drawScanlinesAndGlass(palette, W, H);
      drawStatusIndicator(palette, W, H, isSilent, timeSec);

      renderedFrames += 1;
      lastDrawTime = now;
    }

    function loop() {
      if (!isRunning || isDestroyed) return;
      renderFrame();
      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(loop);
      }
    }

    function start() {
      if (isDestroyed || isRunning) return;
      isRunning = true;
      lastFrameTs = nowMs();
      renderFrame();
      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(loop);
      }
    }

    function stop() {
      isRunning = false;
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      rafId = null;
    }

    function setMode(nextMode) {
      if (!VALID_MODES[nextMode]) return mode;
      mode = nextMode;
      renderFrame();
      return mode;
    }

    function setTheme(nextTheme) {
      if (!VALID_THEMES[nextTheme]) return theme;
      theme = nextTheme;
      cachedBarGrad = null;
      cachedVignette = null;
      renderFrame();
      return theme;
    }

    function setStatusText(text) {
      statusText = text != null ? String(text) : '';
      if (!isRunning) {
        renderFrame();
      }
    }

    function resize() {
      syncCanvasSize();
      if (!isRunning && renderedFrames > 0) {
        renderFrame();
      }
    }

    function getFrameStats() {
      return {
        mode,
        theme,
        width: logicalWidth,
        height: logicalHeight,
        rms,
        peakFreq,
        renderedFrames,
        lastDrawTime,
      };
    }

    function onWindowResize() {
      resize();
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', onWindowResize);
    }
    if (typeof ResizeObserver === 'function' && canvas) {
      try {
        resizeObserver = new ResizeObserver(() => resize());
        resizeObserver.observe(canvas);
      } catch (_err) {
        resizeObserver = null;
      }
    }

    // Paint an authentic powered-on initial frame immediately
    syncCanvasSize();
    renderFrame();

    function destroy() {
      if (isDestroyed) return;
      stop();
      isDestroyed = true;
      if (resizeObserver) {
        try {
          resizeObserver.disconnect();
        } catch (_err) {
          // Ignore disconnect errors
        }
        resizeObserver = null;
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', onWindowResize);
      }
    }

    return {
      start,
      stop,
      setMode,
      setTheme,
      getMode: () => mode,
      getTheme: () => theme,
      setStatusText,
      renderFrame,
      getFrameStats,
      resize,
      destroy,
    };
  };
})();
