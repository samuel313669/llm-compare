(function (global) {
  const TR808 = (global.TR808 = global.TR808 || {});

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const WHITE_PITCH_CLASS = {
    0: true, 2: true, 4: true, 5: true, 7: true, 9: true, 11: true,
  };

  // Required upper octave C4–C5, plus lower white keys C3–B3.
  // Lower black keys stay unmapped so S/D/G/H/J keep the required layout.
  const KEY_TO_MIDI = {
    z: 48, x: 50, c: 52, v: 53, b: 55, n: 57, m: 59,
    a: 60, w: 61, s: 62, e: 63, d: 64, f: 65,
    t: 66, g: 67, y: 68, h: 69, u: 70, j: 71, k: 72,
  };

  function midiToNoteName(midi) {
    const n = Number(midi);
    const name = NOTE_NAMES[((n % 12) + 12) % 12];
    const octave = Math.floor(n / 12) - 1;
    return name + octave;
  }

  function buildKeyboardLayout() {
    const midiToKey = Object.create(null);
    Object.keys(KEY_TO_MIDI).forEach(function (key) {
      midiToKey[KEY_TO_MIDI[key]] = key;
    });

    const layout = [];
    for (let midi = 48; midi <= 72; midi += 1) {
      layout.push({
        midi: midi,
        note: midiToNoteName(midi),
        type: WHITE_PITCH_CLASS[midi % 12] ? 'white' : 'black',
        key: midiToKey[midi] || null,
      });
    }
    return layout;
  }

  function normalizeKeyToken(key) {
    if (key == null) return null;
    let token = String(key);
    if (!token) return null;
    if (token.length > 1 && /^Key[A-Z]$/i.test(token)) {
      token = token.charAt(3);
    }
    return token.toLowerCase();
  }

  TR808.KEY_TO_MIDI = KEY_TO_MIDI;
  TR808.KEYBOARD_LAYOUT = buildKeyboardLayout();

  TR808.keyToMidi = function keyToMidi(key) {
    const token = normalizeKeyToken(key);
    if (!token) return null;
    if (Object.prototype.hasOwnProperty.call(KEY_TO_MIDI, token)) {
      return KEY_TO_MIDI[token];
    }
    return null;
  };

  function isTypingTarget(target) {
    if (!target || !target.tagName) return false;
    const tag = String(target.tagName).toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select';
  }

  function eventKeyToken(event) {
    if (!event) return null;
    if (event.key && String(event.key).length === 1) return event.key;
    if (event.code) return event.code;
    return event.key || null;
  }

  function readMidiAttr(el) {
    if (!el || typeof el.getAttribute !== 'function') return null;
    if (typeof el.hasAttribute === 'function' && !el.hasAttribute('data-midi')) return null;
    const raw = el.getAttribute('data-midi');
    if (raw == null || raw === '') return null;
    const midi = Number(raw);
    return isFinite(midi) ? midi : null;
  }

  function findMidiElement(start, root) {
    let el = start;
    while (el && el !== root) {
      const midi = readMidiAttr(el);
      if (midi != null) return { el: el, midi: midi };
      el = el.parentNode || el.parentElement || null;
    }
    if (root) {
      const midi = readMidiAttr(root);
      if (midi != null) return { el: root, midi: midi };
    }
    return null;
  }

  function queryMidiKeys(scope) {
    if (!scope || typeof scope.querySelectorAll !== 'function') return [];
    try {
      return scope.querySelectorAll('[data-midi]');
    } catch (err) {
      return [];
    }
  }

  function defaultBindTarget() {
    if (global.window) return global.window;
    if (global.document) return global.document;
    return global;
  }

  function resolvePointerRoot(target) {
    if (!target || target === global.window || target === global) {
      return global.document || global.window || null;
    }
    if (typeof target.querySelectorAll === 'function' || typeof target.addEventListener === 'function') {
      return target;
    }
    return global.document || null;
  }

  function resolveKeyTarget() {
    return global.window || global.document || null;
  }

  TR808.createKeyboardController = function createKeyboardController(handlers) {
    const hooks = handlers || {};
    const holdCounts = Object.create(null);
    const heldOrder = [];
    const computerHeld = Object.create(null);
    const pointerHeld = Object.create(null);
    const apiHeld = Object.create(null);
    const wiredKeys = typeof WeakSet === 'function' ? new WeakSet() : null;
    const wiredKeyList = [];

    let bound = false;
    let unlockedOnce = false;
    let keyTarget = null;
    let pointerRoot = null;
    let windowTarget = null;
    let usePointer = typeof global.PointerEvent === 'function';

    function callHook(name, arg) {
      const fn = hooks[name];
      if (typeof fn === 'function') fn(arg);
    }

    function maybeUnlock() {
      if (unlockedOnce) return;
      unlockedOnce = true;
      if (typeof hooks.unlock === 'function') hooks.unlock();
    }

    function heldNotes() {
      return heldOrder.slice();
    }

    function addHold(midi) {
      const note = Number(midi);
      if (!isFinite(note)) return;
      const next = (holdCounts[note] || 0) + 1;
      holdCounts[note] = next;
      if (next === 1) {
        heldOrder.push(note);
        callHook('noteOn', note);
      }
    }

    function removeHold(midi) {
      const note = Number(midi);
      if (!isFinite(note)) return;
      const current = holdCounts[note] || 0;
      if (current <= 0) return;
      if (current === 1) {
        delete holdCounts[note];
        const idx = heldOrder.indexOf(note);
        if (idx !== -1) heldOrder.splice(idx, 1);
        callHook('noteOff', note);
      } else {
        holdCounts[note] = current - 1;
      }
    }

    function pressMidi(midi) {
      const note = Number(midi);
      if (!isFinite(note)) return;
      maybeUnlock();
      if (apiHeld[note]) return;
      apiHeld[note] = true;
      addHold(note);
    }

    function releaseMidi(midi) {
      const note = Number(midi);
      if (!isFinite(note)) return;
      if (!apiHeld[note]) return;
      delete apiHeld[note];
      removeHold(note);
    }

    function pressComputerKey(token) {
      const holdKey = normalizeKeyToken(token);
      const midi = TR808.keyToMidi(holdKey);
      if (midi == null || !holdKey) return false;
      if (computerHeld[holdKey] != null) return true;
      computerHeld[holdKey] = midi;
      addHold(midi);
      return true;
    }

    function releaseComputerKey(token) {
      const holdKey = normalizeKeyToken(token);
      if (!holdKey || !Object.prototype.hasOwnProperty.call(computerHeld, holdKey)) return false;
      const midi = computerHeld[holdKey];
      delete computerHeld[holdKey];
      removeHold(midi);
      return true;
    }

    function releaseAllComputerKeys() {
      Object.keys(computerHeld).forEach(function (key) {
        const midi = computerHeld[key];
        delete computerHeld[key];
        removeHold(midi);
      });
    }

    function pointerIdOf(event) {
      if (event && typeof event.pointerId === 'number') return String(event.pointerId);
      return 'mouse';
    }

    function wireKeyElement(el) {
      if (!el || typeof el.addEventListener !== 'function') return;
      if (wiredKeys) {
        if (wiredKeys.has(el)) return;
        wiredKeys.add(el);
      } else if (wiredKeyList.indexOf(el) !== -1) {
        return;
      } else {
        wiredKeyList.push(el);
      }
      el.addEventListener('pointerleave', onPointerLeave);
      el.addEventListener('pointerup', onPointerUp);
      el.addEventListener('pointercancel', onPointerCancel);
      if (!usePointer) {
        el.addEventListener('mouseleave', onMouseLeave);
        el.addEventListener('mouseup', onMouseUp);
      }
    }

    function pressPointer(event, midi) {
      const id = pointerIdOf(event);
      if (pointerHeld[id] != null) {
        if (pointerHeld[id] === midi) return;
        removeHold(pointerHeld[id]);
      }
      pointerHeld[id] = midi;
      addHold(midi);
    }

    function releasePointer(event) {
      const id = pointerIdOf(event);
      if (!Object.prototype.hasOwnProperty.call(pointerHeld, id)) return;
      const midi = pointerHeld[id];
      delete pointerHeld[id];
      removeHold(midi);
    }

    function releaseAllPointers() {
      Object.keys(pointerHeld).forEach(function (id) {
        const midi = pointerHeld[id];
        delete pointerHeld[id];
        removeHold(midi);
      });
    }

    function onKeyDown(event) {
      if (!bound || !event || event.repeat) return;
      if (isTypingTarget(event.target)) return;
      const token = eventKeyToken(event);
      if (TR808.keyToMidi(token) == null) return;
      maybeUnlock();
      if (typeof event.preventDefault === 'function') event.preventDefault();
      pressComputerKey(token);
    }

    function onKeyUp(event) {
      if (!bound || !event) return;
      const token = eventKeyToken(event);
      const released = token != null ? releaseComputerKey(token) : false;
      if (!released && event.code) releaseComputerKey(event.code);
    }

    function onPointerDown(event) {
      if (!bound || !event) return;
      if (typeof event.button === 'number' && event.button !== 0) return;
      const hit = findMidiElement(event.target, pointerRoot);
      if (!hit) return;
      maybeUnlock();
      if (typeof event.preventDefault === 'function') event.preventDefault();
      wireKeyElement(hit.el);
      if (hit.el && typeof hit.el.setPointerCapture === 'function' && typeof event.pointerId === 'number') {
        try { hit.el.setPointerCapture(event.pointerId); } catch (err) { /* capture is optional */ }
      }
      pressPointer(event, hit.midi);
    }

    function onPointerUp(event) {
      if (!bound) return;
      releasePointer(event);
    }

    function onPointerCancel(event) {
      if (!bound) return;
      releasePointer(event);
    }

    function onPointerLeave(event) {
      if (!bound || !event) return;
      const hit = findMidiElement(event.currentTarget || event.target, pointerRoot);
      if (!hit) return;
      const id = pointerIdOf(event);
      if (pointerHeld[id] === hit.midi) releasePointer(event);
    }

    function onMouseDown(event) {
      onPointerDown(event);
    }

    function onMouseUp(event) {
      onPointerUp(event);
    }

    function onMouseLeave(event) {
      onPointerLeave(event);
    }

    function onWindowBlur() {
      if (!bound) return;
      releaseAllComputerKeys();
      releaseAllPointers();
    }

    function bind(target) {
      if (bound) unbind();

      const root = target || defaultBindTarget();
      keyTarget = resolveKeyTarget();
      pointerRoot = resolvePointerRoot(root);
      windowTarget = global.window || keyTarget;
      usePointer = typeof global.PointerEvent === 'function';

      if (keyTarget && typeof keyTarget.addEventListener === 'function') {
        keyTarget.addEventListener('keydown', onKeyDown);
        keyTarget.addEventListener('keyup', onKeyUp);
      }

      const queryScope = (pointerRoot && typeof pointerRoot.querySelectorAll === 'function')
        ? pointerRoot
        : (global.document || null);
      const keys = queryMidiKeys(queryScope);
      for (let i = 0; i < keys.length; i += 1) {
        wireKeyElement(keys[i]);
      }

      if (pointerRoot && typeof pointerRoot.addEventListener === 'function') {
        if (usePointer) {
          pointerRoot.addEventListener('pointerdown', onPointerDown);
          pointerRoot.addEventListener('pointerup', onPointerUp);
          pointerRoot.addEventListener('pointercancel', onPointerCancel);
        } else {
          pointerRoot.addEventListener('mousedown', onMouseDown);
          pointerRoot.addEventListener('mouseup', onMouseUp);
        }
      }

      if (windowTarget && typeof windowTarget.addEventListener === 'function') {
        windowTarget.addEventListener('blur', onWindowBlur);
        if (usePointer) {
          windowTarget.addEventListener('pointerup', onPointerUp);
          windowTarget.addEventListener('pointercancel', onPointerCancel);
        } else {
          windowTarget.addEventListener('mouseup', onMouseUp);
        }
      }

      bound = true;
      return api;
    }

    function unbind() {
      if (keyTarget && typeof keyTarget.removeEventListener === 'function') {
        keyTarget.removeEventListener('keydown', onKeyDown);
        keyTarget.removeEventListener('keyup', onKeyUp);
      }
      if (pointerRoot && typeof pointerRoot.removeEventListener === 'function') {
        pointerRoot.removeEventListener('pointerdown', onPointerDown);
        pointerRoot.removeEventListener('pointerup', onPointerUp);
        pointerRoot.removeEventListener('pointercancel', onPointerCancel);
        pointerRoot.removeEventListener('mousedown', onMouseDown);
        pointerRoot.removeEventListener('mouseup', onMouseUp);
      }
      if (windowTarget && typeof windowTarget.removeEventListener === 'function') {
        windowTarget.removeEventListener('blur', onWindowBlur);
        windowTarget.removeEventListener('pointerup', onPointerUp);
        windowTarget.removeEventListener('pointercancel', onPointerCancel);
        windowTarget.removeEventListener('mouseup', onMouseUp);
      }

      releaseAllComputerKeys();
      releaseAllPointers();
      Object.keys(apiHeld).forEach(function (note) {
        delete apiHeld[note];
        removeHold(Number(note));
      });

      bound = false;
      keyTarget = null;
      pointerRoot = null;
      windowTarget = null;
      return api;
    }

    const api = {
      bind: bind,
      unbind: unbind,
      pressMidi: pressMidi,
      releaseMidi: releaseMidi,
      heldNotes: heldNotes,
    };

    return api;
  };
})(typeof window !== 'undefined' ? window : globalThis);
