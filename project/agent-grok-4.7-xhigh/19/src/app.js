(function (global) {
  const TR808 = (global.TR808 = global.TR808 || {});

  const state = {
    ctx: null,
    engine: null,
    sequencer: null,
    keyboard: null,
    unlocked: false,
    bpm: 120,
    swing: 0,
    pattern: null,
    bassNotes: null,
    tracks: {},
    synthParams: null,
    currentPreset: null,
    heldNotes: {},
  };

  function ensurePatternState() {
    if (!state.pattern) state.pattern = TR808.emptyPattern();
    if (!state.bassNotes) {
      state.bassNotes = [36, 36, 36, 36, 39, 39, 36, 36, 41, 41, 36, 36, 34, 34, 36, 43];
    }
    if (!state.synthParams) {
      state.synthParams = Object.assign({}, TR808.defaultSynthParams);
    }
    TR808.TRACK_IDS.forEach(function (id) {
      if (!state.tracks[id]) state.tracks[id] = { id: id, mute: false, volume: 0.9 };
    });
  }

  function applyPresetData(preset) {
    if (!preset) return;
    state.currentPreset = preset.name;
    state.bpm = preset.bpm;
    state.swing = preset.swing;
    state.pattern = TR808.clonePattern(preset.pattern);
    state.bassNotes = preset.bassNotes.slice();
    state.synthParams = Object.assign({}, TR808.defaultSynthParams, preset.synth || {});
    if (state.sequencer) {
      state.sequencer.setBpm(state.bpm);
      state.sequencer.setSwing(state.swing);
      state.sequencer.setPattern(state.pattern);
      state.sequencer.setBassNotes(state.bassNotes);
    }
    if (state.engine) state.engine.synth.setParams(state.synthParams);
  }

  function loadDefaultPreset() {
    const preset = TR808.getPreset('Classic Hip-Hop');
    applyPresetData(preset);
  }

  function syncSequencerFromState() {
    if (!state.sequencer) return;
    state.sequencer.setBpm(state.bpm);
    state.sequencer.setSwing(state.swing);
    state.sequencer.setPattern(state.pattern);
    state.sequencer.setBassNotes(state.bassNotes);
  }

  function pullSequencerToState() {
    if (!state.sequencer) return;
    const transport = state.sequencer.getTransport();
    state.bpm = transport.bpm;
    state.swing = transport.swing;
    state.pattern = state.sequencer.getPattern();
    state.bassNotes = state.sequencer.getBassNotes();
  }

  async function unlockAudio() {
    ensurePatternState();
    if (!state.ctx) {
      const Ctor = global.AudioContext || global.webkitAudioContext;
      state.ctx = new Ctor();
      state.engine = TR808.createEngine(state.ctx);
      state.engine.synth.setParams(state.synthParams);
      TR808.TRACK_IDS.forEach(function (id) {
        state.engine.mixer.setTrackVolume(id, state.tracks[id].volume);
        state.engine.mixer.setTrackMute(id, state.tracks[id].mute);
      });
      state.sequencer = TR808.createSequencer(state.engine);
      syncSequencerFromState();
    }
    if (state.ctx.state === 'suspended') {
      await state.ctx.resume();
    }
    state.unlocked = state.ctx.state === 'running';
    const led = document.getElementById('power-led');
    if (led) led.classList.toggle('on', state.unlocked);
    return state.unlocked;
  }

  function bindUnlock() {
    const unlock = function () { unlockAudio(); };
    document.addEventListener('pointerdown', unlock, { passive: true });
    document.addEventListener('keydown', unlock);
  }

  function bindPads() {
    document.querySelectorAll('[data-voice]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        await unlockAudio();
        state.engine.trigger(btn.getAttribute('data-voice'));
      });
    });
  }

  function midiFreq(midi) {
    return TR808.midiToFreq(midi);
  }

  function noteOn(midi) {
    const note = Number(midi);
    state.heldNotes[note] = true;
    return unlockAudio().then(function () {
      if (!state.engine || !state.heldNotes[note]) return;
      state.engine.synth.noteOn(midiFreq(note), undefined, 1);
    });
  }

  function noteOff(midi) {
    const note = Number(midi);
    delete state.heldNotes[note];
    if (state.engine) state.engine.synth.noteOff(midiFreq(note));
  }

  function getActiveVoices() {
    const held = {};
    Object.keys(state.heldNotes).forEach(function (note) {
      held[note] = true;
    });
    if (state.keyboard) {
      state.keyboard.heldNotes().forEach(function (note) {
        held[note] = true;
      });
    }
    return Object.keys(held).length;
  }

  function bindKeyboard() {
    state.keyboard = TR808.createKeyboardController({
      unlock: function () { unlockAudio(); },
      noteOn: function (midi) {
        unlockAudio().then(function () {
          if (!state.engine) return;
          state.heldNotes[midi] = true;
          state.engine.synth.noteOn(midiFreq(midi), undefined, 1);
        });
      },
      noteOff: function (midi) {
        delete state.heldNotes[midi];
        if (state.engine) state.engine.synth.noteOff(midiFreq(midi));
      },
    });
    state.keyboard.bind(document);
  }

  function getTracks() {
    ensurePatternState();
    return TR808.TRACK_IDS.map(function (id) {
      if (state.engine) {
        const track = state.engine.mixer.tracks[id];
        return { id: id, mute: track.mute, volume: track.volume };
      }
      return { id: id, mute: state.tracks[id].mute, volume: state.tracks[id].volume };
    });
  }

  function boot() {
    ensurePatternState();
    loadDefaultPreset();
    bindUnlock();
    bindPads();

    global.__TR808__ = {
      ready: false,
      unlockAudio: unlockAudio,
      getAudioState: function () {
        return {
          unlocked: state.unlocked,
          contextState: state.ctx ? state.ctx.state : 'none',
          sampleRate: state.ctx ? state.ctx.sampleRate : 0,
        };
      },
      trigger: async function (voice, opts) {
        await unlockAudio();
        return state.engine.trigger(voice, undefined, opts);
      },
      renderVoice: function (voice, duration, opts) {
        return TR808.renderVoiceOffline(voice, duration, opts);
      },
      renderHatChoke: function () {
        return TR808.renderHatChokeOffline();
      },
      renderSynth: function (opts) {
        return TR808.renderSynthOffline(opts);
      },
      setSynthParams: function (partial) {
        ensurePatternState();
        Object.assign(state.synthParams, partial || {});
        if (state.engine) state.engine.synth.setParams(partial);
        return state.engine
          ? Object.assign({}, state.engine.synth.params)
          : Object.assign({}, state.synthParams);
      },
      getSynthParams: function () {
        ensurePatternState();
        if (state.engine) return Object.assign({}, state.engine.synth.params);
        return Object.assign({}, state.synthParams);
      },
      previewSchedule: function (opts) {
        return TR808.previewSchedule(opts);
      },
      setBpm: function (bpm) {
        ensurePatternState();
        state.bpm = Math.min(180, Math.max(60, Number(bpm)));
        if (state.sequencer) state.sequencer.setBpm(state.bpm);
      },
      setSwing: function (swing) {
        ensurePatternState();
        state.swing = Math.min(0.75, Math.max(0, Number(swing)));
        if (state.sequencer) state.sequencer.setSwing(state.swing);
      },
      getTransport: function () {
        ensurePatternState();
        if (state.sequencer) return state.sequencer.getTransport();
        return { bpm: state.bpm, swing: state.swing, playing: false, currentStep: -1 };
      },
      play: async function () {
        await unlockAudio();
        syncSequencerFromState();
        state.sequencer.play();
      },
      stop: function () {
        if (state.sequencer) state.sequencer.stop();
      },
      toggleStep: function (track, step) {
        ensurePatternState();
        state.currentPreset = null;
        if (state.sequencer) {
          state.sequencer.toggleStep(track, step);
          pullSequencerToState();
        } else if (state.pattern[track]) {
          state.pattern[track][step] = !state.pattern[track][step];
        }
      },
      setStep: function (track, step, on) {
        ensurePatternState();
        state.currentPreset = null;
        if (state.sequencer) {
          state.sequencer.setStep(track, step, on);
          pullSequencerToState();
        } else if (state.pattern[track]) {
          state.pattern[track][step] = Boolean(on);
        }
      },
      getPattern: function () {
        ensurePatternState();
        return state.sequencer ? state.sequencer.getPattern() : TR808.clonePattern(state.pattern);
      },
      setPattern: function (pattern) {
        ensurePatternState();
        state.pattern = TR808.clonePattern(pattern);
        if (state.sequencer) state.sequencer.setPattern(state.pattern);
      },
      clearPattern: function () {
        ensurePatternState();
        state.currentPreset = null;
        state.pattern = TR808.emptyPattern();
        if (state.sequencer) state.sequencer.clearPattern();
      },
      randomizePattern: function () {
        ensurePatternState();
        const next = TR808.randomizePattern();
        state.currentPreset = null;
        state.pattern = next.pattern;
        state.bassNotes = next.bassNotes;
        if (state.sequencer) {
          state.sequencer.setPattern(state.pattern);
          state.sequencer.setBassNotes(state.bassNotes);
        }
        return TR808.clonePattern(state.pattern);
      },
      getBassNotes: function () {
        ensurePatternState();
        return state.sequencer ? state.sequencer.getBassNotes() : state.bassNotes.slice();
      },
      setBassNotes: function (notes) {
        ensurePatternState();
        state.bassNotes = notes.slice();
        if (state.sequencer) state.sequencer.setBassNotes(notes);
      },
      setTrackMute: function (id, mute) {
        ensurePatternState();
        if (state.tracks[id]) state.tracks[id].mute = Boolean(mute);
        if (state.engine) state.engine.mixer.setTrackMute(id, mute);
      },
      setTrackVolume: function (id, volume) {
        ensurePatternState();
        const value = Math.min(1, Math.max(0, Number(volume)));
        if (state.tracks[id]) state.tracks[id].volume = value;
        if (state.engine) state.engine.mixer.setTrackVolume(id, value);
      },
      setMasterVolume: function (volume) {
        const value = Math.min(1, Math.max(0, Number(volume)));
        if (state.engine) state.engine.mixer.setMasterVolume(value);
      },
      getAnalyser: function () {
        return state.engine ? state.engine.mixer.analyser : null;
      },
      getTracks: getTracks,
      listPresets: function () {
        return TR808.listPresets();
      },
      loadPreset: function (name) {
        const preset = TR808.getPreset(name);
        if (!preset) return null;
        applyPresetData(preset);
        return preset.name;
      },
      getCurrentPreset: function () {
        return state.currentPreset;
      },
      keyToMidi: function (key) {
        return TR808.keyToMidi(key);
      },
      noteOn: noteOn,
      noteOff: noteOff,
      getActiveVoices: getActiveVoices,
      getHeldNotes: function () {
        const held = {};
        Object.keys(state.heldNotes).forEach(function (note) { held[note] = true; });
        if (state.keyboard) {
          state.keyboard.heldNotes().forEach(function (note) { held[note] = true; });
        }
        return Object.keys(held).map(Number);
      },
    };

    if (typeof TR808.initUI === 'function') TR808.initUI();
    bindKeyboard();
    global.__TR808__.ready = true;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
