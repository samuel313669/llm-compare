(function (global) {
  const TR808 = (global.TR808 = global.TR808 || {});

  const ANGLE_MIN = -135;
  const ANGLE_SPAN = 270;
  const DRAG_PIXELS = 180;
  const WHEEL_NORM = 0.035;
  const FINE_SCALE = 0.25;

  const knobMeta = typeof WeakMap === 'function' ? new WeakMap() : null;
  const boundList = [];

  let drag = null;
  let selectLock = 0;
  let prevUserSelect = '';
  let prevWebkitUserSelect = '';

  function clamp(value, min, max) {
    if (typeof TR808.clamp === 'function') return TR808.clamp(value, min, max);
    return Math.min(max, Math.max(min, value));
  }

  function isFiniteNumber(value) {
    return typeof value === 'number' && isFinite(value);
  }

  function parseNumber(raw, fallback) {
    if (raw == null || raw === '') return fallback;
    const n = Number(raw);
    return isFiniteNumber(n) ? n : fallback;
  }

  function cssEscape(value) {
    const text = String(value);
    if (global.CSS && typeof global.CSS.escape === 'function') {
      return global.CSS.escape(text);
    }
    return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  function decimalPlaces(step) {
    const text = String(step);
    const dot = text.indexOf('.');
    if (dot < 0) return 0;
    return Math.min(8, text.length - dot - 1);
  }

  function readConfig(el) {
    let min = parseNumber(el.getAttribute('data-min'), 0);
    let max = parseNumber(el.getAttribute('data-max'), 1);
    if (max < min) {
      const swap = min;
      min = max;
      max = swap;
    }
    const step = Math.abs(parseNumber(el.getAttribute('data-step'), 0));
    const curve = el.getAttribute('data-curve') === 'log' ? 'log' : 'linear';
    const fallback = min;
    const value = parseNumber(el.getAttribute('data-value'), fallback);
    return {
      name: el.getAttribute('data-knob') || '',
      min: min,
      max: max,
      step: step,
      curve: curve,
      value: value,
    };
  }

  function usesLog(cfg) {
    return cfg.curve === 'log' && cfg.min > 0 && cfg.max > cfg.min;
  }

  function snapValue(value, cfg) {
    let next = clamp(value, cfg.min, cfg.max);
    if (cfg.step > 0) {
      const steps = Math.round((next - cfg.min) / cfg.step);
      next = cfg.min + steps * cfg.step;
      const places = decimalPlaces(cfg.step);
      if (places > 0) next = Number(next.toFixed(places));
      next = clamp(next, cfg.min, cfg.max);
    }
    return next;
  }

  function valueToNorm(value, cfg) {
    const v = clamp(value, cfg.min, cfg.max);
    if (usesLog(cfg)) {
      return Math.log(v / cfg.min) / Math.log(cfg.max / cfg.min);
    }
    const span = cfg.max - cfg.min;
    if (span === 0) return 0;
    return (v - cfg.min) / span;
  }

  function normToValue(norm, cfg) {
    const n = clamp(norm, 0, 1);
    let value;
    if (usesLog(cfg)) {
      value = cfg.min * Math.pow(cfg.max / cfg.min, n);
    } else {
      value = cfg.min + n * (cfg.max - cfg.min);
    }
    return snapValue(value, cfg);
  }

  function valuesEqual(a, b) {
    return a === b || Math.abs(a - b) < 1e-9;
  }

  function rotateTarget(el) {
    if (!el || typeof el.querySelector !== 'function') return el;
    return el.querySelector('.knob-cap') || el;
  }

  function applyVisual(el, value, cfg) {
    const next = snapValue(value, cfg);
    const norm = valueToNorm(next, cfg);
    const angle = ANGLE_MIN + norm * ANGLE_SPAN;
    const target = rotateTarget(el);
    if (target && target.style) {
      target.style.transform = 'rotate(' + angle + 'deg)';
    }
    el.setAttribute('data-value', String(next));
    if (typeof el.setAttribute === 'function') {
      el.setAttribute('aria-valuemin', String(cfg.min));
      el.setAttribute('aria-valuemax', String(cfg.max));
      el.setAttribute('aria-valuenow', String(next));
    }
    return next;
  }

  function emitChange(el, name, value) {
    const meta = knobMeta ? knobMeta.get(el) : null;
    const onChange = meta ? meta.onChange : el && el._tr808KnobOnChange;
    if (typeof onChange === 'function') {
      onChange(name, value, el);
    }
  }

  function currentValue(el, cfg) {
    return snapValue(parseNumber(el.getAttribute('data-value'), cfg.value), cfg);
  }

  function preventSelectStart(event) {
    event.preventDefault();
  }

  function lockSelection() {
    const doc = global.document;
    if (!doc || !doc.body) return;
    selectLock += 1;
    if (selectLock !== 1) return;
    prevUserSelect = doc.body.style.userSelect;
    prevWebkitUserSelect = doc.body.style.webkitUserSelect;
    doc.body.style.userSelect = 'none';
    doc.body.style.webkitUserSelect = 'none';
    doc.addEventListener('selectstart', preventSelectStart);
    const selection = global.getSelection && global.getSelection();
    if (selection && typeof selection.removeAllRanges === 'function') {
      selection.removeAllRanges();
    }
  }

  function unlockSelection() {
    const doc = global.document;
    selectLock = Math.max(0, selectLock - 1);
    if (selectLock !== 0 || !doc || !doc.body) return;
    doc.body.style.userSelect = prevUserSelect;
    doc.body.style.webkitUserSelect = prevWebkitUserSelect;
    doc.removeEventListener('selectstart', preventSelectStart);
    const selection = global.getSelection && global.getSelection();
    if (selection && typeof selection.removeAllRanges === 'function') {
      selection.removeAllRanges();
    }
  }

  function resolveRoot(root) {
    if (root && typeof root.querySelectorAll === 'function') return root;
    if (typeof root === 'string' && global.document) {
      return global.document.querySelector(root) || global.document;
    }
    return global.document || null;
  }

  function collectKnobs(root) {
    const scope = resolveRoot(root);
    const list = [];
    if (!scope) return list;
    if (scope.nodeType === 1 && typeof scope.matches === 'function' && scope.matches('[data-knob]')) {
      list.push(scope);
    }
    const found = scope.querySelectorAll('[data-knob]');
    for (let i = 0; i < found.length; i += 1) {
      if (list.indexOf(found[i]) === -1) list.push(found[i]);
    }
    return list;
  }

  function rememberKnob(el) {
    if (boundList.indexOf(el) === -1) boundList.push(el);
  }

  function endDrag(event) {
    if (!drag) return;
    if (event && drag.pointerId != null && event.pointerId != null && event.pointerId !== drag.pointerId) {
      return;
    }
    const el = drag.el;
    if (el && el.classList) el.classList.remove('dragging');
    if (el && drag.pointerId != null && typeof el.releasePointerCapture === 'function') {
      try {
        el.releasePointerCapture(drag.pointerId);
      } catch (err) {
        /* capture may already be released */
      }
    }
    drag = null;
    unlockSelection();
    const win = global.window || global;
    if (win && typeof win.removeEventListener === 'function') {
      win.removeEventListener('pointermove', onPointerMove);
      win.removeEventListener('pointerup', onPointerUp);
      win.removeEventListener('pointercancel', onPointerUp);
      win.removeEventListener('mousemove', onMouseMove);
      win.removeEventListener('mouseup', onMouseUp);
    }
  }

  function applyDragNorm(el, norm) {
    const cfg = readConfig(el);
    const next = normToValue(norm, cfg);
    const prev = currentValue(el, cfg);
    applyVisual(el, next, cfg);
    if (!valuesEqual(next, prev)) {
      emitChange(el, cfg.name, next);
    }
    if (drag) drag.lastValue = next;
  }

  function onPointerMove(event) {
    if (!drag) return;
    if (drag.pointerId != null && event.pointerId != null && event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    const dy = drag.startY - event.clientY;
    const scale = event.shiftKey ? FINE_SCALE : 1;
    const nextNorm = clamp(drag.startNorm + (dy / DRAG_PIXELS) * scale, 0, 1);
    applyDragNorm(drag.el, nextNorm);
  }

  function onPointerUp(event) {
    endDrag(event);
  }

  function onMouseMove(event) {
    if (!drag) return;
    event.preventDefault();
    const dy = drag.startY - event.clientY;
    const scale = event.shiftKey ? FINE_SCALE : 1;
    const nextNorm = clamp(drag.startNorm + (dy / DRAG_PIXELS) * scale, 0, 1);
    applyDragNorm(drag.el, nextNorm);
  }

  function onMouseUp() {
    endDrag(null);
  }

  function beginDrag(el, clientY, pointerId, shiftKey) {
    const cfg = readConfig(el);
    const value = currentValue(el, cfg);
    applyVisual(el, value, cfg);
    drag = {
      el: el,
      pointerId: pointerId,
      startY: clientY,
      startNorm: valueToNorm(value, cfg),
      lastValue: value,
      shiftKey: Boolean(shiftKey),
    };
    if (el.classList) el.classList.add('dragging');
    lockSelection();
  }

  function onPointerDown(event) {
    if (event.button != null && event.button !== 0) return;
    const el = event.currentTarget;
    event.preventDefault();
    beginDrag(el, event.clientY, event.pointerId, event.shiftKey);
    if (typeof el.setPointerCapture === 'function' && event.pointerId != null) {
      try {
        el.setPointerCapture(event.pointerId);
      } catch (err) {
        /* ignore capture failures */
      }
    }
    const win = global.window || global;
    win.addEventListener('pointermove', onPointerMove, { passive: false });
    win.addEventListener('pointerup', onPointerUp);
    win.addEventListener('pointercancel', onPointerUp);
  }

  function onMouseDown(event) {
    if (event.button != null && event.button !== 0) return;
    if (global.PointerEvent) return;
    const el = event.currentTarget;
    event.preventDefault();
    beginDrag(el, event.clientY, null, event.shiftKey);
    const win = global.window || global;
    win.addEventListener('mousemove', onMouseMove);
    win.addEventListener('mouseup', onMouseUp);
  }

  function wheelDirection(event) {
    let delta = event.deltaY;
    if (event.deltaMode === 1) delta *= 16;
    if (event.deltaMode === 2) delta *= 800;
    if (delta < 0) return 1;
    if (delta > 0) return -1;
    if (event.deltaX < 0) return 1;
    if (event.deltaX > 0) return -1;
    return 0;
  }

  function onWheel(event) {
    const el = event.currentTarget;
    const dir = wheelDirection(event);
    if (!dir) return;
    event.preventDefault();
    const cfg = readConfig(el);
    const value = currentValue(el, cfg);
    let next;
    if (cfg.step > 0) {
      next = snapValue(value + dir * cfg.step, cfg);
    } else {
      const amount = (event.shiftKey ? WHEEL_NORM * FINE_SCALE : WHEEL_NORM) * dir;
      next = normToValue(valueToNorm(value, cfg) + amount, cfg);
    }
    if (valuesEqual(next, value)) return;
    applyVisual(el, next, cfg);
    emitChange(el, cfg.name, next);
  }

  function prepareKnob(el) {
    if (!el || !el.style) return;
    el.style.touchAction = 'none';
    el.style.userSelect = 'none';
    el.style.webkitUserSelect = 'none';
    if (!el.style.cursor) el.style.cursor = 'ns-resize';
    if (!el.getAttribute('role')) el.setAttribute('role', 'slider');
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
  }

  function bindOne(el, onChange) {
    prepareKnob(el);
    const cfg = readConfig(el);
    applyVisual(el, currentValue(el, cfg), cfg);

    if (knobMeta) {
      const existing = knobMeta.get(el);
      if (existing) {
        existing.onChange = onChange;
        rememberKnob(el);
        return;
      }
      knobMeta.set(el, { onChange: onChange });
    } else if (el._tr808KnobBound) {
      el._tr808KnobOnChange = onChange;
      rememberKnob(el);
      return;
    } else {
      el._tr808KnobBound = true;
      el._tr808KnobOnChange = onChange;
    }

    rememberKnob(el);
    if (typeof global.PointerEvent === 'function') {
      el.addEventListener('pointerdown', onPointerDown);
    } else {
      el.addEventListener('mousedown', onMouseDown);
    }
    el.addEventListener('wheel', onWheel, { passive: false });
  }

  function findKnobsByName(name) {
    const key = String(name);
    const matches = [];
    const doc = global.document;
    if (doc && typeof doc.querySelectorAll === 'function') {
      const found = doc.querySelectorAll('[data-knob="' + cssEscape(key) + '"]');
      for (let i = 0; i < found.length; i += 1) matches.push(found[i]);
    }
    if (matches.length) return matches;
    for (let i = 0; i < boundList.length; i += 1) {
      const el = boundList[i];
      if (el && el.getAttribute && el.getAttribute('data-knob') === key) matches.push(el);
    }
    return matches;
  }

  TR808.bindKnobs = function bindKnobs(root, onChange) {
    const knobs = collectKnobs(root);
    for (let i = 0; i < knobs.length; i += 1) {
      bindOne(knobs[i], onChange);
    }
    return knobs;
  };

  TR808.setKnobValue = function setKnobValue(name, value) {
    const numeric = Number(value);
    if (!isFiniteNumber(numeric)) return null;
    const knobs = findKnobsByName(name);
    let last = null;
    for (let i = 0; i < knobs.length; i += 1) {
      const el = knobs[i];
      const cfg = readConfig(el);
      last = applyVisual(el, numeric, cfg);
    }
    return last;
  };
})(typeof window !== 'undefined' ? window : globalThis);
