/**
 * TR-808 Workstation — Module 3B: Playable 2-Octave Mini Synthesizer Keyboard
 * Pure Vanilla JS (zero external dependencies, zero ES module syntax, single-file safe)
 *
 * Exports on window.TR808:
 *   - TR808.SynthKeyboard
 */
(function (TR808) {
  'use strict';

  var MIN_OCTAVE = 1;
  var MAX_OCTAVE = 5;
  var DEFAULT_BASE_OCTAVE = 3;
  var DEFAULT_OCTAVES = 2;
  var MIN_OCTAVES = 1;
  var MAX_OCTAVES = 4;

  var NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var BLACK_PITCH_CLASSES = {
    1: true,
    3: true,
    6: true,
    8: true,
    10: true
  };

  // Musical center positions of black keys in units of white-key widths from the start of an octave.
  // Slightly offset from exact cracks to mirror real hardware synth keybeds and leave generous white-key hit zones.
  var BLACK_KEY_CENTER_OFFSETS = {
    1: 0.96,  // C# between C (0) and D (1)
    3: 2.04,  // D# between D (1) and E (2)
    6: 3.95,  // F# between F (3) and G (4)
    8: 5.00,  // G# between G (4) and A (5)
    10: 6.05  // A# between A (5) and B (6)
  };
  var BLACK_KEY_WIDTH_RATIO = 0.62;

  var KEY_MAP = [
    { id: 'KeyA',      code: 'KeyA',      key: 'a', offset: 0,  label: 'A' },
    { id: 'KeyW',      code: 'KeyW',      key: 'w', offset: 1,  label: 'W' },
    { id: 'KeyS',      code: 'KeyS',      key: 's', offset: 2,  label: 'S' },
    { id: 'KeyE',      code: 'KeyE',      key: 'e', offset: 3,  label: 'E' },
    { id: 'KeyD',      code: 'KeyD',      key: 'd', offset: 4,  label: 'D' },
    { id: 'KeyF',      code: 'KeyF',      key: 'f', offset: 5,  label: 'F' },
    { id: 'KeyT',      code: 'KeyT',      key: 't', offset: 6,  label: 'T' },
    { id: 'KeyG',      code: 'KeyG',      key: 'g', offset: 7,  label: 'G' },
    { id: 'KeyY',      code: 'KeyY',      key: 'y', offset: 8,  label: 'Y' },
    { id: 'KeyH',      code: 'KeyH',      key: 'h', offset: 9,  label: 'H' },
    { id: 'KeyU',      code: 'KeyU',      key: 'u', offset: 10, label: 'U' },
    { id: 'KeyJ',      code: 'KeyJ',      key: 'j', offset: 11, label: 'J' },
    { id: 'KeyK',      code: 'KeyK',      key: 'k', offset: 12, label: 'K' },
    { id: 'KeyO',      code: 'KeyO',      key: 'o', offset: 13, label: 'O' },
    { id: 'KeyL',      code: 'KeyL',      key: 'l', offset: 14, label: 'L' },
    { id: 'KeyP',      code: 'KeyP',      key: 'p', offset: 15, label: 'P' },
    { id: 'Semicolon', code: 'Semicolon', key: ';', offset: 16, label: ';' }
  ];

  var CODE_TO_BINDING = {};
  var KEY_TO_BINDING = {};
  var OFFSET_TO_BINDING = {};

  for (var i = 0; i < KEY_MAP.length; i++) {
    var b = KEY_MAP[i];
    CODE_TO_BINDING[b.code] = b;
    KEY_TO_BINDING[b.key] = b;
    OFFSET_TO_BINDING[b.offset] = b;
  }
  // Handle shifted semicolon key fallback if e.code is absent in synthetic events
  KEY_TO_BINDING[':'] = CODE_TO_BINDING.Semicolon;

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function formatMidiNoteName(midi) {
    if (typeof TR808.midiToNoteName === 'function') {
      return TR808.midiToNoteName(midi);
    }
    var n = Math.round(Number(midi));
    if (!Number.isFinite(n)) {
      return '';
    }
    var octave = Math.floor(n / 12) - 1;
    var pitchClass = ((n % 12) + 12) % 12;
    return NOTE_NAMES[pitchClass] + octave;
  }

  function isEditableElement(el) {
    if (!el || el.nodeType !== 1) {
      return false;
    }
    var tag = el.tagName ? el.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return true;
    }
    if (el.isContentEditable) {
      return true;
    }
    return false;
  }

  function resolveKeyBinding(e) {
    if (!e) {
      return null;
    }
    if (typeof e.code === 'string' && e.code && Object.prototype.hasOwnProperty.call(CODE_TO_BINDING, e.code)) {
      return CODE_TO_BINDING[e.code];
    }
    if (typeof e.key === 'string' && e.key) {
      var lower = e.key.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(KEY_TO_BINDING, lower)) {
        return KEY_TO_BINDING[lower];
      }
    }
    return null;
  }

  function resolveOctaveShift(e) {
    if (!e) {
      return 0;
    }
    if (e.code === 'KeyZ') return -1;
    if (e.code === 'KeyX') return 1;
    if (typeof e.key === 'string') {
      var lower = e.key.toLowerCase();
      if (lower === 'z') return -1;
      if (lower === 'x') return 1;
    }
    return 0;
  }

  /**
   * 2-Octave Playable Hardware Mini Synthesizer Keyboard.
   */
  class SynthKeyboard {
    constructor(containerEl, options) {
      var opts = options && typeof options === 'object' ? options : {};
      var targetEl = typeof containerEl === 'string'
        ? document.querySelector(containerEl)
        : containerEl;

      if (!targetEl || targetEl.nodeType !== 1) {
        throw new Error('TR808.SynthKeyboard requires a valid container DOM element.');
      }

      this.containerEl = targetEl;
      this.baseOctave = clamp(
        Number.isFinite(Number(opts.baseOctave)) ? Math.round(Number(opts.baseOctave)) : DEFAULT_BASE_OCTAVE,
        MIN_OCTAVE,
        MAX_OCTAVE
      );
      this.octaves = clamp(
        Number.isFinite(Number(opts.octaves)) ? Math.round(Number(opts.octaves)) : DEFAULT_OCTAVES,
        MIN_OCTAVES,
        MAX_OCTAVES
      );
      this._maxOffset = this.octaves * 12;

      this.onNoteOn = typeof opts.onNoteOn === 'function' ? opts.onNoteOn : null;
      this.onNoteOff = typeof opts.onNoteOff === 'function' ? opts.onNoteOff : null;
      this.onOctaveChange = typeof opts.onOctaveChange === 'function' ? opts.onOctaveChange : null;

      // Reference-counted active sources per MIDI note: Map<midi, Set<sourceId>>
      this._activeSources = new Map();
      // Currently held computer keys: Map<bindingId, { midi, noteName, sourceId }>
      this._heldKeys = new Map();
      // Currently active pointer touches/mouse drags: Map<pointerId, { midi, sourceId }>
      this._activePointers = new Map();
      this._pointerActive = false;
      this._primaryPointerId = null;

      // External sequencer highlight state: Set<midi>
      this._seqHighlightedMidis = new Set();

      // DOM lookups
      this._keysWrapper = null;
      this._keyRecords = [];
      this._keyElementsByMidi = new Map();
      this._destroyed = false;

      // Bound listeners for clean teardown
      this._boundKeyDown = this._onKeyDown.bind(this);
      this._boundKeyUp = this._onKeyUp.bind(this);
      this._boundPointerDown = this._onPointerDown.bind(this);
      this._boundPointerEnter = this._onPointerEnter.bind(this);
      this._boundPointerMove = this._onPointerMove.bind(this);
      this._boundPointerUp = this._onPointerUp.bind(this);
      this._boundBlur = this._onWindowBlur.bind(this);
      this._boundVisibilityChange = this._onVisibilityChange.bind(this);

      this._render();
      this._bindEvents();
    }

    _offsetToMidi(offset) {
      return (this.baseOctave + 1) * 12 + offset;
    }

    _render() {
      var totalKeys = this.octaves * 12 + 1;
      var whiteCount = this.octaves * 7 + 1;
      var blackWidthPct = (BLACK_KEY_WIDTH_RATIO / whiteCount) * 100;

      this.containerEl.innerHTML = '';

      var wrapper = document.createElement('div');
      wrapper.className = 'kbd-keys';
      wrapper.setAttribute('role', 'group');
      wrapper.setAttribute('aria-label', 'Synthesizer Keyboard');
      wrapper.style.position = 'relative';
      wrapper.style.display = 'flex';
      wrapper.style.isolation = 'isolate';
      wrapper.style.touchAction = 'none';
      wrapper.style.userSelect = 'none';
      wrapper.style.setProperty('--kbd-white-count', String(whiteCount));

      this._keysWrapper = wrapper;
      this._keyRecords = [];
      this._keyElementsByMidi.clear();

      for (var offset = 0; offset < totalKeys; offset++) {
        var pitchClass = offset % 12;
        var octaveIndex = Math.floor(offset / 12);
        var isBlack = !!BLACK_PITCH_CLASSES[pitchClass];
        var isRootC = pitchClass === 0;
        var binding = Object.prototype.hasOwnProperty.call(OFFSET_TO_BINDING, offset)
          ? OFFSET_TO_BINDING[offset]
          : null;
        var shortcut = binding ? binding.label : '';

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kbd-key ' + (isBlack ? 'kbd-black' : 'kbd-white') + (isRootC ? ' kbd-octave-root' : '');
        btn.dataset.offset = String(offset);
        btn.dataset.shortcut = shortcut;
        btn.setAttribute('aria-pressed', 'false');

        if (isBlack) {
          var centerInWhites = octaveIndex * 7 + BLACK_KEY_CENTER_OFFSETS[pitchClass];
          var centerPct = (centerInWhites / whiteCount) * 100;
          btn.style.position = 'absolute';
          btn.style.top = '0';
          btn.style.zIndex = '2';
          btn.style.left = 'calc(' + centerPct.toFixed(4) + '% - (var(--kbd-black-width, ' + blackWidthPct.toFixed(4) + '%) / 2))';
          btn.style.width = 'var(--kbd-black-width, ' + blackWidthPct.toFixed(4) + '%)';
        } else {
          btn.style.flex = '1 1 0%';
        }

        var shortcutEl = document.createElement('span');
        shortcutEl.className = 'kbd-shortcut';
        shortcutEl.setAttribute('aria-hidden', 'true');
        shortcutEl.textContent = shortcut;
        if (!shortcut) {
          shortcutEl.hidden = true;
        }

        var noteLabelEl = document.createElement('span');
        noteLabelEl.className = 'kbd-note-label';
        noteLabelEl.setAttribute('aria-hidden', 'true');
        if (isBlack) {
          noteLabelEl.hidden = true;
        }

        btn.appendChild(shortcutEl);
        btn.appendChild(noteLabelEl);
        btn.addEventListener('pointerenter', this._boundPointerEnter);

        wrapper.appendChild(btn);

        this._keyRecords.push({
          el: btn,
          noteLabelEl: noteLabelEl,
          offset: offset,
          pitchClass: pitchClass,
          isBlack: isBlack,
          isRootC: isRootC,
          shortcut: shortcut
        });
      }

      this._updateKeyMetadata();
      this.containerEl.appendChild(wrapper);
    }

    _updateKeyMetadata() {
      this._keyElementsByMidi.clear();

      for (var i = 0; i < this._keyRecords.length; i++) {
        var rec = this._keyRecords[i];
        var midi = this._offsetToMidi(rec.offset);
        var noteName = formatMidiNoteName(midi);

        rec.el.dataset.midi = String(midi);
        rec.el.dataset.note = noteName;
        rec.el.setAttribute(
          'aria-label',
          rec.shortcut ? (noteName + ' (' + rec.shortcut + ')') : noteName
        );

        if (!rec.isBlack) {
          rec.noteLabelEl.textContent = rec.isRootC ? noteName : NOTE_NAMES[rec.pitchClass];
        } else {
          rec.noteLabelEl.textContent = '';
        }

        rec.el.classList.toggle('is-active', this._activeSources.has(midi));
        rec.el.setAttribute('aria-pressed', this._activeSources.has(midi) ? 'true' : 'false');
        rec.el.classList.toggle('is-seq-active', this._seqHighlightedMidis.has(midi));

        this._keyElementsByMidi.set(midi, rec.el);
      }
    }

    _bindEvents() {
      this._keysWrapper.addEventListener('pointerdown', this._boundPointerDown);
      window.addEventListener('keydown', this._boundKeyDown);
      window.addEventListener('keyup', this._boundKeyUp);
      window.addEventListener('pointermove', this._boundPointerMove);
      window.addEventListener('pointerup', this._boundPointerUp);
      window.addEventListener('pointercancel', this._boundPointerUp);
      window.addEventListener('blur', this._boundBlur);
      document.addEventListener('visibilitychange', this._boundVisibilityChange);
    }

    _setKeyActiveVisual(midi, active) {
      var el = this._keyElementsByMidi.get(midi);
      if (!el) {
        return;
      }
      el.classList.toggle('is-active', !!active);
      el.setAttribute('aria-pressed', active ? 'true' : 'false');
    }

    _acquireNote(midi, sourceId, sourceType) {
      if (this._destroyed || !Number.isFinite(midi)) {
        return;
      }
      var sources = this._activeSources.get(midi);
      var wasActive = !!(sources && sources.size > 0);
      if (!sources) {
        sources = new Set();
        this._activeSources.set(midi, sources);
      }
      sources.add(sourceId);

      if (!wasActive) {
        this._setKeyActiveVisual(midi, true);
        if (this.onNoteOn) {
          this.onNoteOn(midi, formatMidiNoteName(midi), sourceType);
        }
      }
    }

    _releaseNote(midi, sourceId, sourceType) {
      if (!Number.isFinite(midi)) {
        return;
      }
      var sources = this._activeSources.get(midi);
      if (!sources || !sources.has(sourceId)) {
        return;
      }
      sources.delete(sourceId);

      if (sources.size === 0) {
        this._activeSources.delete(midi);
        this._setKeyActiveVisual(midi, false);
        if (this.onNoteOff) {
          this.onNoteOff(midi, formatMidiNoteName(midi), sourceType);
        }
      }
    }

    _findKeyElement(target) {
      if (!target || typeof target.closest !== 'function' || !this._keysWrapper) {
        return null;
      }
      var keyEl = target.closest('.kbd-key');
      if (!keyEl || !this._keysWrapper.contains(keyEl)) {
        return null;
      }
      return keyEl;
    }

    _onKeyDown(e) {
      if (this._destroyed || !e) {
        return;
      }
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      if (isEditableElement(document.activeElement)) {
        return;
      }

      var octaveDelta = resolveOctaveShift(e);
      if (octaveDelta !== 0) {
        this.shiftOctave(octaveDelta);
        return;
      }

      var binding = resolveKeyBinding(e);
      if (!binding || binding.offset > this._maxOffset) {
        return;
      }

      // Already held (guard against synthetic duplicate keydown without e.repeat)
      if (this._heldKeys.has(binding.id)) {
        return;
      }

      var midi = this._offsetToMidi(binding.offset);
      var noteName = formatMidiNoteName(midi);
      var sourceId = 'kbd:' + binding.id;

      this._heldKeys.set(binding.id, {
        midi: midi,
        noteName: noteName,
        sourceId: sourceId
      });

      this._acquireNote(midi, sourceId, 'keyboard');
    }

    _onKeyUp(e) {
      if (this._destroyed || !e) {
        return;
      }
      var binding = resolveKeyBinding(e);
      if (!binding) {
        return;
      }
      var held = this._heldKeys.get(binding.id);
      if (!held) {
        return;
      }
      this._heldKeys.delete(binding.id);
      this._releaseNote(held.midi, held.sourceId, 'keyboard');
    }

    _onPointerDown(e) {
      if (this._destroyed || !e) {
        return;
      }
      // Ignore non-primary mouse buttons (e.g., right-click / middle-click)
      if (e.pointerType === 'mouse' && typeof e.button === 'number' && e.button !== 0) {
        return;
      }
      var keyEl = this._findKeyElement(e.target);
      if (!keyEl) {
        return;
      }

      e.preventDefault();

      var midi = Number(keyEl.dataset.midi);
      if (!Number.isFinite(midi)) {
        return;
      }

      var pointerId = typeof e.pointerId === 'number' ? e.pointerId : 0;
      var sourceId = 'ptr:' + pointerId;

      // If same pointerId was somehow still tracked, release previous note first
      var prev = this._activePointers.get(pointerId);
      if (prev && prev.midi !== null) {
        this._releaseNote(prev.midi, prev.sourceId, 'pointer');
      }

      this._pointerActive = true;
      this._primaryPointerId = pointerId;
      this._activePointers.set(pointerId, {
        midi: midi,
        sourceId: sourceId
      });

      this._acquireNote(midi, sourceId, 'pointer');
    }

    _glidePointerToKey(pointerId, keyEl) {
      var entry = this._activePointers.get(pointerId);
      if (!entry && this._primaryPointerId !== null) {
        entry = this._activePointers.get(this._primaryPointerId);
      }
      if (!entry) {
        return;
      }

      var nextMidi = keyEl ? Number(keyEl.dataset.midi) : null;
      if (nextMidi !== null && !Number.isFinite(nextMidi)) {
        nextMidi = null;
      }

      if (entry.midi === nextMidi) {
        return;
      }

      var prevMidi = entry.midi;
      entry.midi = nextMidi;

      if (prevMidi !== null) {
        this._releaseNote(prevMidi, entry.sourceId, 'pointer');
      }
      if (nextMidi !== null) {
        this._acquireNote(nextMidi, entry.sourceId, 'pointer');
      }
    }

    _onPointerEnter(e) {
      if (this._destroyed || !this._pointerActive || !e) {
        return;
      }
      var keyEl = this._findKeyElement(e.currentTarget || e.target);
      if (!keyEl) {
        return;
      }
      var pointerId = typeof e.pointerId === 'number' ? e.pointerId : this._primaryPointerId;
      this._glidePointerToKey(pointerId, keyEl);
    }

    _onPointerMove(e) {
      if (this._destroyed || !this._pointerActive || !e) {
        return;
      }
      var pointerId = typeof e.pointerId === 'number' ? e.pointerId : this._primaryPointerId;
      if (!this._activePointers.has(pointerId)) {
        return;
      }

      // Guard against mouse button released outside the window
      if (e.isTrusted && e.pointerType === 'mouse' && typeof e.buttons === 'number' && e.buttons === 0) {
        this._releasePointer(pointerId);
        return;
      }

      // Touch and pen glissando use elementFromPoint because implicit capture suppresses pointerenter on sibling keys
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        if (typeof document.elementFromPoint === 'function') {
          var hit = document.elementFromPoint(e.clientX, e.clientY);
          var keyEl = this._findKeyElement(hit);
          this._glidePointerToKey(pointerId, keyEl);
        }
      }
    }

    _releasePointer(pointerId) {
      var entry = this._activePointers.get(pointerId);
      if (!entry) {
        return;
      }
      this._activePointers.delete(pointerId);
      if (entry.midi !== null) {
        this._releaseNote(entry.midi, entry.sourceId, 'pointer');
      }
      if (this._activePointers.size === 0) {
        this._pointerActive = false;
        this._primaryPointerId = null;
      } else if (this._primaryPointerId === pointerId) {
        var remaining = this._activePointers.keys().next();
        this._primaryPointerId = remaining.done ? null : remaining.value;
      }
    }

    _onPointerUp(e) {
      if (this._destroyed || this._activePointers.size === 0) {
        return;
      }
      if (e && typeof e.pointerId === 'number' && this._activePointers.has(e.pointerId)) {
        this._releasePointer(e.pointerId);
        return;
      }
      // Fallback for synthetic pointerup events without matching pointerId
      var ids = Array.from(this._activePointers.keys());
      for (var i = 0; i < ids.length; i++) {
        this._releasePointer(ids[i]);
      }
    }

    _onWindowBlur() {
      this.releaseAll();
    }

    _onVisibilityChange() {
      if (document.hidden) {
        this.releaseAll();
      }
    }

    /**
     * Set base octave (clamped 1..5). Releases active notes, updates key metadata, and notifies callback.
     */
    setOctave(oct) {
      var numeric = Number(oct);
      if (!Number.isFinite(numeric)) {
        return this.baseOctave;
      }
      var next = clamp(Math.round(numeric), MIN_OCTAVE, MAX_OCTAVE);
      if (next === this.baseOctave) {
        return this.baseOctave;
      }

      this.releaseAll();
      this.baseOctave = next;
      this._updateKeyMetadata();

      if (this.onOctaveChange) {
        this.onOctaveChange(this.baseOctave);
      }
      return this.baseOctave;
    }

    /**
     * Shift base octave by delta (e.g. -1 or +1).
     */
    shiftOctave(delta) {
      var d = Number(delta);
      if (!Number.isFinite(d) || d === 0) {
        return this.baseOctave;
      }
      return this.setOctave(this.baseOctave + d);
    }

    /**
     * Return current base octave (1..5).
     */
    getOctave() {
      return this.baseOctave;
    }

    /**
     * Return sorted array of currently held MIDI note numbers.
     */
    getActiveNotes() {
      return Array.from(this._activeSources.keys()).sort(function (a, b) {
        return a - b;
      });
    }

    /**
     * Toggle subtle external highlight (e.g. sequencer bass note indicator) with `.is-seq-active`.
     * Pass (null, false) to clear all external highlights.
     */
    highlightNote(midi, active) {
      if (midi === null || midi === undefined) {
        if (!active) {
          this._seqHighlightedMidis.forEach(function (m) {
            var el = this._keyElementsByMidi.get(m);
            if (el) {
              el.classList.remove('is-seq-active');
            }
          }, this);
          this._seqHighlightedMidis.clear();
        }
        return;
      }

      var n = Math.round(Number(midi));
      if (!Number.isFinite(n)) {
        return;
      }

      var isOn = !!active;
      if (isOn) {
        this._seqHighlightedMidis.add(n);
      } else {
        this._seqHighlightedMidis.delete(n);
      }

      var keyEl = this._keyElementsByMidi.get(n);
      if (keyEl) {
        keyEl.classList.toggle('is-seq-active', isOn);
      }
    }

    /**
     * Release all currently active keyboard and pointer notes cleanly.
     */
    releaseAll() {
      if (this._heldKeys.size > 0) {
        var heldList = Array.from(this._heldKeys.values());
        this._heldKeys.clear();
        for (var i = 0; i < heldList.length; i++) {
          this._releaseNote(heldList[i].midi, heldList[i].sourceId, 'keyboard');
        }
      }

      if (this._activePointers.size > 0) {
        var ptrList = Array.from(this._activePointers.values());
        this._activePointers.clear();
        this._pointerActive = false;
        this._primaryPointerId = null;
        for (var j = 0; j < ptrList.length; j++) {
          if (ptrList[j].midi !== null) {
            this._releaseNote(ptrList[j].midi, ptrList[j].sourceId, 'pointer');
          }
        }
      } else {
        this._pointerActive = false;
        this._primaryPointerId = null;
      }

      // Defensive sweep in case any stray source remained
      if (this._activeSources.size > 0) {
        var strayMidis = Array.from(this._activeSources.keys());
        for (var k = 0; k < strayMidis.length; k++) {
          var strayMidi = strayMidis[k];
          this._activeSources.delete(strayMidi);
          this._setKeyActiveVisual(strayMidi, false);
          if (this.onNoteOff) {
            this.onNoteOff(strayMidi, formatMidiNoteName(strayMidi), 'keyboard');
          }
        }
      }
    }

    /**
     * Cleanly release notes and remove all DOM/window/document event listeners.
     */
    destroy() {
      if (this._destroyed) {
        return;
      }
      this.releaseAll();
      this._destroyed = true;

      if (this._keysWrapper) {
        this._keysWrapper.removeEventListener('pointerdown', this._boundPointerDown);
      }
      for (var i = 0; i < this._keyRecords.length; i++) {
        this._keyRecords[i].el.removeEventListener('pointerenter', this._boundPointerEnter);
      }

      window.removeEventListener('keydown', this._boundKeyDown);
      window.removeEventListener('keyup', this._boundKeyUp);
      window.removeEventListener('pointermove', this._boundPointerMove);
      window.removeEventListener('pointerup', this._boundPointerUp);
      window.removeEventListener('pointercancel', this._boundPointerUp);
      window.removeEventListener('blur', this._boundBlur);
      document.removeEventListener('visibilitychange', this._boundVisibilityChange);

      this._seqHighlightedMidis.clear();
      this._keyElementsByMidi.clear();
      this._keyRecords = [];
      this._keysWrapper = null;
    }
  }

  SynthKeyboard.MIN_OCTAVE = MIN_OCTAVE;
  SynthKeyboard.MAX_OCTAVE = MAX_OCTAVE;
  SynthKeyboard.KEY_MAP = KEY_MAP.slice();

  TR808.SynthKeyboard = SynthKeyboard;
})(window.TR808 = window.TR808 || {});
