/**
 * Playable Polyphonic Mini Synthesizer Keyboard
 * Pure native JS + DOM Pointer/Keyboard events — registers TR808.createPianoKeyboard.
 * Features ref-counted polyphony (zero stuck notes), pointer multi-touch and drag
 * glissando, authentic black-key percentage layout, and safe octave shifting.
 */
TR808.createPianoKeyboard = function createPianoKeyboard(container, options) {
  const opts = options || {};
  const octaves =
    typeof opts.octaves === 'number' && Number.isFinite(opts.octaves) && opts.octaves >= 1
      ? Math.round(opts.octaves)
      : 2;
  const minBaseMidi =
    typeof opts.minBaseMidi === 'number' && Number.isFinite(opts.minBaseMidi)
      ? Math.round(opts.minBaseMidi)
      : 24;
  const maxBaseMidi =
    typeof opts.maxBaseMidi === 'number' && Number.isFinite(opts.maxBaseMidi)
      ? Math.round(opts.maxBaseMidi)
      : 72;
  const totalKeys = octaves * 12 + 1;

  const onNoteOn = typeof opts.onNoteOn === 'function' ? opts.onNoteOn : null;
  const onNoteOff = typeof opts.onNoteOff === 'function' ? opts.onNoteOff : null;
  const onOctaveChange = typeof opts.onOctaveChange === 'function' ? opts.onOctaveChange : null;
  const onBeforeInteract = typeof opts.onBeforeInteract === 'function' ? opts.onBeforeInteract : null;

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const IS_BLACK_PC = { 1: true, 3: true, 6: true, 8: true, 10: true };
  // Subtle acoustic-piano micro-offsets (fraction of a white key width)
  const BLACK_MICRO_OFFSET = {
    1: -0.05,  // C# slightly left
    3: 0.05,   // D# slightly right
    6: -0.06,  // F# slightly left
    8: 0,      // G# centered
    10: 0.06,  // A# slightly right
  };

  // PC keyboard semitone mapping relative to baseMidi
  const KEY_TO_OFFSET = {
    a: 0,
    w: 1,
    s: 2,
    e: 3,
    d: 4,
    f: 5,
    t: 6,
    g: 7,
    y: 8,
    h: 9,
    u: 10,
    j: 11,
    k: 12,
    o: 13,
    l: 14,
    p: 15,
    ';': 16,
    "'": 17,
  };

  const OFFSET_TO_KEY = {};
  Object.keys(KEY_TO_OFFSET).forEach((k) => {
    OFFSET_TO_KEY[KEY_TO_OFFSET[k]] = k;
  });

  function clampBaseMidi(midi) {
    const num = Math.round(Number(midi));
    const fallback = 48;
    const val = Number.isFinite(num) ? num : fallback;
    return Math.max(minBaseMidi, Math.min(maxBaseMidi, val));
  }

  function getNoteName(midi) {
    if (TR808.Presets && typeof TR808.Presets.midiToNoteName === 'function') {
      return TR808.Presets.midiToNoteName(midi);
    }
    const n = Math.round(Number(midi));
    const name = NOTE_NAMES[((n % 12) + 12) % 12];
    const octave = Math.floor(n / 12) - 1;
    return name + octave;
  }

  function isTextInputTarget(target) {
    if (!target || typeof target !== 'object') return false;
    const tag = target.tagName ? String(target.tagName).toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return Boolean(target.isContentEditable);
  }

  function normalizeKey(e) {
    const raw = typeof e.key === 'string' ? e.key.toLowerCase() : '';
    if (raw === ':') return ';';
    if (raw === '"') return "'";
    if (raw && raw !== 'unidentified' && raw !== 'dead') {
      return raw;
    }
    if (e.code === 'Semicolon') return ';';
    if (e.code === 'Quote') return "'";
    if (e.code && e.code.indexOf('Key') === 0 && e.code.length === 4) {
      return e.code.charAt(3).toLowerCase();
    }
    return raw;
  }

  function calcPointerVelocity(e, keyEl) {
    if (!keyEl || typeof keyEl.getBoundingClientRect !== 'function') return 0.85;
    const rect = keyEl.getBoundingClientRect();
    if (!rect || rect.height <= 0 || typeof e.clientY !== 'number') return 0.85;
    const ratio = (e.clientY - rect.top) / rect.height;
    const clamped = Math.max(0, Math.min(1, ratio));
    return Number((0.62 + clamped * 0.36).toFixed(3));
  }

  let baseMidi = clampBaseMidi(opts.baseMidi !== undefined ? opts.baseMidi : 48);
  let destroyed = false;

  // Reference-counted active note sources: midi -> Set<sourceId>
  const activeSourcesByMidi = new Map();
  // Currently held PC keys: normalizedKey -> midi played when pressed
  const activeKeyMidi = new Map();
  // Currently held pointers: pointerId -> midi | null (null when dragged off keys)
  const activePointerMidi = new Map();
  // Rendered key element lookup: midi -> HTMLElement
  const keyElsByMidi = new Map();

  const rootEl = document.createElement('div');
  rootEl.className = 'kb-keys';
  rootEl.setAttribute('role', 'group');
  rootEl.setAttribute('aria-label', 'Piano Keyboard');

  function updateKeyVisual(midi, isActive) {
    const el = keyElsByMidi.get(midi);
    if (!el) return;
    el.classList.toggle('is-active', Boolean(isActive));
    el.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  }

  function renderKeys() {
    keyElsByMidi.clear();
    rootEl.innerHTML = '';

    // First pass: count white keys for exact percentage geometry
    let whiteCount = 0;
    for (let offset = 0; offset < totalKeys; offset += 1) {
      const midi = baseMidi + offset;
      const pc = ((midi % 12) + 12) % 12;
      if (!IS_BLACK_PC[pc]) whiteCount += 1;
    }
    if (whiteCount <= 0) return;

    const whiteWidthPct = 100 / whiteCount;
    const blackWidthPct = whiteWidthPct * 0.62;
    const whiteFrag = document.createDocumentFragment();
    const blackFrag = document.createDocumentFragment();

    let whiteIndex = -1;
    for (let offset = 0; offset < totalKeys; offset += 1) {
      const midi = baseMidi + offset;
      const pc = ((midi % 12) + 12) % 12;
      const isBlack = Boolean(IS_BLACK_PC[pc]);
      const noteName = getNoteName(midi);
      const mappedKey = Object.prototype.hasOwnProperty.call(OFFSET_TO_KEY, offset)
        ? OFFSET_TO_KEY[offset]
        : '';

      const keyEl = document.createElement('div');
      keyEl.className = `piano-key ${isBlack ? 'is-black' : 'is-white'}`;
      keyEl.setAttribute('role', 'button');
      keyEl.setAttribute('tabindex', '-1');
      keyEl.setAttribute('data-midi', String(midi));
      keyEl.setAttribute('data-note', noteName);
      keyEl.setAttribute('data-key', mappedKey);
      keyEl.setAttribute('aria-label', mappedKey ? `${noteName} (${mappedKey.toUpperCase()})` : noteName);

      const isActive = activeSourcesByMidi.has(midi) && activeSourcesByMidi.get(midi).size > 0;
      keyEl.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      if (isActive) {
        keyEl.classList.add('is-active');
      }

      if (isBlack) {
        const micro = (BLACK_MICRO_OFFSET[pc] || 0) * whiteWidthPct;
        const leftPct = (whiteIndex + 1) * whiteWidthPct - blackWidthPct / 2 + micro;
        const clampedLeft = Math.max(0, Math.min(100 - blackWidthPct, leftPct));
        keyEl.style.width = `${blackWidthPct.toFixed(4)}%`;
        keyEl.style.left = `${clampedLeft.toFixed(4)}%`;
      } else {
        whiteIndex += 1;
        keyEl.style.width = `${whiteWidthPct.toFixed(4)}%`;
        keyEl.style.flex = `0 0 ${whiteWidthPct.toFixed(4)}%`;
      }

      if (!isBlack && pc === 0) {
        const noteLabel = document.createElement('span');
        noteLabel.className = 'key-note-label';
        noteLabel.textContent = noteName;
        keyEl.appendChild(noteLabel);
      }

      if (mappedKey) {
        const hintEl = document.createElement('span');
        hintEl.className = 'key-hint';
        hintEl.textContent = mappedKey.toUpperCase();
        keyEl.appendChild(hintEl);
      }

      keyElsByMidi.set(midi, keyEl);
      if (isBlack) {
        blackFrag.appendChild(keyEl);
      } else {
        whiteFrag.appendChild(keyEl);
      }
    }

    rootEl.appendChild(whiteFrag);
    rootEl.appendChild(blackFrag);
    rootEl.setAttribute('aria-label', `Piano Keyboard ${getRangeLabel()}`);
  }

  function pressNote(midi, velocity, source) {
    if (destroyed) return;
    const note = Math.round(Number(midi));
    if (!Number.isFinite(note) || note < 0 || note > 127) return;
    const src = source !== undefined && source !== null ? String(source) : 'api';
    const rawVel = Number(velocity);
    const vel = Number.isFinite(rawVel) ? Math.max(0.05, Math.min(1, rawVel)) : 0.85;

    let sources = activeSourcesByMidi.get(note);
    if (!sources) {
      sources = new Set();
      activeSourcesByMidi.set(note, sources);
    }
    if (sources.has(src)) return;

    const wasIdle = sources.size === 0;
    sources.add(src);

    if (wasIdle) {
      updateKeyVisual(note, true);
      if (onBeforeInteract) {
        onBeforeInteract();
      }
      if (onNoteOn) {
        onNoteOn(note, vel, src);
      }
    }
  }

  function releaseNote(midi, source) {
    const note = Math.round(Number(midi));
    if (!Number.isFinite(note) || note < 0 || note > 127) return;
    const sources = activeSourcesByMidi.get(note);
    if (!sources) return;

    const src = source !== undefined && source !== null ? String(source) : 'api';
    if (!sources.delete(src)) return;

    if (sources.size === 0) {
      activeSourcesByMidi.delete(note);
      updateKeyVisual(note, false);
      if (onNoteOff) {
        onNoteOff(note, src);
      }
    }
  }

  function releaseKeyboardNotes() {
    activeKeyMidi.clear();
    const pending = [];
    activeSourcesByMidi.forEach((sources, midi) => {
      sources.forEach((src) => {
        if (src.indexOf('kbd:') === 0) {
          pending.push({ midi, src });
        }
      });
    });
    pending.forEach(({ midi, src }) => {
      releaseNote(midi, src);
    });
  }

  function allNotesOff() {
    activeKeyMidi.clear();
    activePointerMidi.clear();
    if (activeSourcesByMidi.size === 0) return;

    const toRelease = [];
    activeSourcesByMidi.forEach((sources, midi) => {
      const list = Array.from(sources);
      toRelease.push({ midi, source: list[list.length - 1] || 'all' });
    });
    activeSourcesByMidi.clear();

    toRelease.forEach(({ midi, source }) => {
      updateKeyVisual(midi, false);
      if (onNoteOff) {
        onNoteOff(midi, source);
      }
    });
  }

  function getBaseMidi() {
    return baseMidi;
  }

  function getRangeLabel() {
    return `${getNoteName(baseMidi)}–${getNoteName(baseMidi + totalKeys - 1)}`;
  }

  function setBaseMidi(midi) {
    if (destroyed) return baseMidi;
    const next = clampBaseMidi(midi);
    if (next === baseMidi) return baseMidi;
    releaseKeyboardNotes();
    baseMidi = next;
    renderKeys();
    if (onOctaveChange) {
      onOctaveChange(baseMidi);
    }
    return baseMidi;
  }

  function shiftOctave(delta) {
    const d = Math.round(Number(delta));
    if (!Number.isFinite(d) || d === 0) return baseMidi;
    return setBaseMidi(baseMidi + d * 12);
  }

  function getActiveNotes() {
    return Array.from(activeSourcesByMidi.keys()).sort((a, b) => a - b);
  }

  // Pointer helpers (multi-touch + mouse-drag glissando)
  function getKeyElFromPoint(clientX, clientY) {
    if (typeof document === 'undefined' || typeof document.elementFromPoint !== 'function') {
      return null;
    }
    const hit = document.elementFromPoint(clientX, clientY);
    if (!hit || typeof hit.closest !== 'function') return null;
    const keyEl = hit.closest('.piano-key');
    if (!keyEl || !rootEl.contains(keyEl)) return null;
    return keyEl;
  }

  function releasePointer(pointerId) {
    if (!activePointerMidi.has(pointerId)) return;
    const prevMidi = activePointerMidi.get(pointerId);
    activePointerMidi.delete(pointerId);
    if (prevMidi !== null && prevMidi !== undefined) {
      releaseNote(prevMidi, `ptr:${pointerId}`);
    }
  }

  function onPointerDown(e) {
    if (destroyed) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target;
    const keyEl = target && typeof target.closest === 'function' ? target.closest('.piano-key') : null;
    if (!keyEl || !rootEl.contains(keyEl)) return;

    e.preventDefault();
    const pointerId = e.pointerId !== undefined ? e.pointerId : 0;
    const midi = Number(keyEl.getAttribute('data-midi'));
    if (!Number.isFinite(midi)) return;

    // Clean up any stale state for the same pointerId before reassigning
    if (activePointerMidi.has(pointerId)) {
      const prev = activePointerMidi.get(pointerId);
      if (prev !== null && prev !== undefined && prev !== midi) {
        releaseNote(prev, `ptr:${pointerId}`);
      }
    }

    if (typeof rootEl.setPointerCapture === 'function' && e.pointerId !== undefined) {
      try {
        rootEl.setPointerCapture(e.pointerId);
      } catch (_err) {
        // Ignore capture errors on synthetic or cancelled pointers
      }
    }

    activePointerMidi.set(pointerId, midi);
    pressNote(midi, calcPointerVelocity(e, keyEl), `ptr:${pointerId}`);
  }

  function onPointerMove(e) {
    if (destroyed) return;
    const pointerId = e.pointerId !== undefined ? e.pointerId : 0;
    if (!activePointerMidi.has(pointerId)) return;

    if (e.pointerType === 'mouse' && typeof e.buttons === 'number' && (e.buttons & 1) === 0) {
      releasePointer(pointerId);
      return;
    }

    const keyEl = getKeyElFromPoint(e.clientX, e.clientY);
    const prevMidi = activePointerMidi.get(pointerId);
    const nextMidi = keyEl ? Number(keyEl.getAttribute('data-midi')) : null;
    const validNext = nextMidi !== null && Number.isFinite(nextMidi) ? nextMidi : null;

    if (validNext === prevMidi) return;

    activePointerMidi.set(pointerId, validNext);
    if (prevMidi !== null && prevMidi !== undefined) {
      releaseNote(prevMidi, `ptr:${pointerId}`);
    }
    if (validNext !== null) {
      pressNote(validNext, calcPointerVelocity(e, keyEl), `ptr:${pointerId}`);
    }
  }

  function onPointerUpOrCancel(e) {
    const pointerId = e.pointerId !== undefined ? e.pointerId : 0;
    releasePointer(pointerId);
  }

  function onKeyDown(e) {
    if (destroyed) return;
    if (e.repeat) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space' || e.key === ' ') return;
    if (isTextInputTarget(e.target)) return;

    const key = normalizeKey(e);
    if (key === 'z') {
      e.preventDefault();
      shiftOctave(-1);
      return;
    }
    if (key === 'x') {
      e.preventDefault();
      shiftOctave(1);
      return;
    }

    if (!Object.prototype.hasOwnProperty.call(KEY_TO_OFFSET, key)) return;
    const offset = KEY_TO_OFFSET[key];
    if (offset >= totalKeys) return;

    e.preventDefault();
    if (activeKeyMidi.has(key)) return;

    const midi = baseMidi + offset;
    activeKeyMidi.set(key, midi);
    pressNote(midi, 0.85, `kbd:${key}`);
  }

  function onKeyUp(e) {
    if (destroyed) return;
    const key = normalizeKey(e);
    if (!activeKeyMidi.has(key)) return;
    const midi = activeKeyMidi.get(key);
    activeKeyMidi.delete(key);
    releaseNote(midi, `kbd:${key}`);
  }

  function onWindowBlur() {
    allNotesOff();
  }

  function onVisibilityChange() {
    if (document.hidden) {
      allNotesOff();
    }
  }

  function onContextMenu(e) {
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('.piano-key')) {
      e.preventDefault();
    }
  }

  function destroy() {
    if (destroyed) return;
    allNotesOff();
    destroyed = true;

    rootEl.removeEventListener('pointerdown', onPointerDown);
    rootEl.removeEventListener('pointermove', onPointerMove);
    rootEl.removeEventListener('pointerup', onPointerUpOrCancel);
    rootEl.removeEventListener('pointercancel', onPointerUpOrCancel);
    rootEl.removeEventListener('lostpointercapture', onPointerUpOrCancel);
    rootEl.removeEventListener('contextmenu', onContextMenu);

    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerup', onPointerUpOrCancel);
      window.removeEventListener('pointercancel', onPointerUpOrCancel);
      window.removeEventListener('blur', onWindowBlur);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }

    if (rootEl.parentNode) {
      rootEl.parentNode.removeChild(rootEl);
    }
    keyElsByMidi.clear();
  }

  // Initial render and mount
  renderKeys();
  if (container && typeof container.appendChild === 'function') {
    container.innerHTML = '';
    container.appendChild(rootEl);
  }

  // Bind listeners
  rootEl.addEventListener('pointerdown', onPointerDown);
  rootEl.addEventListener('pointermove', onPointerMove);
  rootEl.addEventListener('pointerup', onPointerUpOrCancel);
  rootEl.addEventListener('pointercancel', onPointerUpOrCancel);
  rootEl.addEventListener('lostpointercapture', onPointerUpOrCancel);
  rootEl.addEventListener('contextmenu', onContextMenu);

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerup', onPointerUpOrCancel);
    window.addEventListener('pointercancel', onPointerUpOrCancel);
    window.addEventListener('blur', onWindowBlur);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  return {
    el: rootEl,
    getBaseMidi,
    getRangeLabel,
    setBaseMidi,
    shiftOctave,
    getActiveNotes,
    pressNote,
    releaseNote,
    allNotesOff,
    destroy,
  };
};
