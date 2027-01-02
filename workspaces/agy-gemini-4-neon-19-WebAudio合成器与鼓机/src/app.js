/**
 * TR-808 Workstation — Module 4B: Main Workstation Controller
 * Pure Vanilla JS (zero external dependencies, zero ES module syntax, single-file safe)
 *
 * Exports runtime controller on window.TR808.app:
 *   { getAudioContext, ensureAudioUnlocked, sequencer, visualizer, keyboard,
 *     knobs, getSynthEngine, getDrumEngine, getAudioBus, loadPreset, selectBassStep }
 */
(function (TR808) {
  'use strict';

  var NUM_STEPS = 16;
  var TAP_TIMEOUT_MS = 2000;
  var MAX_TAP_TIMESTAMPS = 5; // Up to 4 tap intervals

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatNote(midi) {
    if (typeof TR808.midiToNoteName === 'function') {
      return TR808.midiToNoteName(midi);
    }
    return String(midi);
  }

  function formatTimeParam(v) {
    return v < 0.1 ? Math.round(v * 1000) + 'ms' : v.toFixed(2) + 's';
  }

  function getStepGroupClass(step) {
    if (step < 4) return 'grp-red';
    if (step < 8) return 'grp-orange';
    if (step < 12) return 'grp-yellow';
    return 'grp-cream';
  }

  function isTextInputElement(el) {
    if (!el || el.nodeType !== 1) return false;
    var tag = el.tagName ? el.tagName.toUpperCase() : '';
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      var type = (el.type || 'text').toLowerCase();
      return type !== 'range' && type !== 'button' && type !== 'checkbox' && type !== 'radio';
    }
    return Boolean(el.isContentEditable);
  }

  function initWorkstation() {
    if (TR808.app) {
      return TR808.app;
    }

    // -------------------------------------------------------------------------
    // 1. Core DOM References
    // -------------------------------------------------------------------------
    var elAudioLed = document.getElementById('audio-led');
    var elAudioStatusText = document.getElementById('audio-status-text');

    var elOledConsole = document.querySelector('.oled-console');
    var elOledCanvas = document.getElementById('oled-canvas');
    var oledModeBtns = Array.prototype.slice.call(document.querySelectorAll('button[data-oled-mode]'));
    var oledThemeBtns = Array.prototype.slice.call(document.querySelectorAll('button[data-oled-theme]'));

    var elBtnPlay = document.getElementById('btn-play');
    var elPlayLed = document.getElementById('play-led');
    var elPlayLabel = document.getElementById('play-btn-label');
    var elBtnTap = document.getElementById('btn-tap');
    var elBpmReadout = document.getElementById('bpm-readout');

    var elBtnRandom = document.getElementById('btn-random');
    var elBtnClear = document.getElementById('btn-clear');
    var elPresetGrid = document.getElementById('preset-grid');

    var elWaveformBank = document.getElementById('waveform-bank');
    var waveformBtns = elWaveformBank
      ? Array.prototype.slice.call(elWaveformBank.querySelectorAll('[data-waveform]'))
      : [];

    var elSeqStepsHeader = document.getElementById('seq-steps-header');
    var elSeqMatrix = document.getElementById('seq-matrix');

    var elBassSelectedStep = document.getElementById('bass-selected-step');
    var elBassSelectedNote = document.getElementById('bass-selected-note');
    var elBtnBassOctDown = document.getElementById('btn-bass-oct-down');
    var elBtnBassDown = document.getElementById('btn-bass-down');
    var elBtnBassUp = document.getElementById('btn-bass-up');
    var elBtnBassOctUp = document.getElementById('btn-bass-oct-up');

    var elBtnOctDown = document.getElementById('btn-oct-down');
    var elOctaveReadout = document.getElementById('octave-readout');
    var elBtnOctUp = document.getElementById('btn-oct-up');
    var elLiveNoteReadout = document.getElementById('live-note-readout');
    var elSynthKeyboard = document.getElementById('synth-keyboard');

    // -------------------------------------------------------------------------
    // 2. Runtime Audio & UI State
    // -------------------------------------------------------------------------
    var audioCtx = null;
    var audioBus = null;
    var drumEngine = null;
    var synthEngine = null;
    var globalUnlockBound = false;

    var masterVolumeNorm = 0.85;

    // Preserved synth parameter cache so knob edits before AudioContext unlock survive
    var synthParams = {
      waveform: 'sawtooth',
      cutoff: 520,
      resonance: 4.5,
      filterEnv: 0.42,
      attack: 0.008,
      decay: 0.28,
      sustain: 0.42,
      release: 0.20,
      level: 0.75
    };

    var selectedBassStep = 0;
    var lastRenderedPlayhead = -1;
    var heldLiveNotes = [];
    var tapTimestamps = [];
    var tapFlashTimer = null;
    var triggerFlashTimers = {};
    var seqHighlightedMidi = null;
    var seqHighlightTimer = null;
    var rafId = null;

    // Cached matrix DOM elements for zero-thrashing 60fps updates
    var presetBtnsById = {};
    var headerStepEls = [];
    var rowElsByTrack = {};
    var padElsByTrack = {};
    var padCols = [];
    var muteBtnByTrack = {};
    var soloBtnByTrack = {};
    var volSliderByTrack = {};
    var auditionBtnByTrack = {};
    var bassNoteLabelEls = [];

    for (var col = 0; col < NUM_STEPS; col++) {
      padCols[col] = [];
    }

    // -------------------------------------------------------------------------
    // 3. Instantiate Core UI Modules (OLED, Sequencer, Keyboard, Knobs)
    // -------------------------------------------------------------------------
    var visualizer = new TR808.OledVisualizer(elOledCanvas, {
      theme: 'amber',
      mode: 'dual'
    });

    var sequencer = new TR808.Sequencer({
      onStepVisual: handleStepVisual
    });

    var keyboard = new TR808.SynthKeyboard(elSynthKeyboard, {
      baseOctave: 3,
      octaves: 2,
      onNoteOn: handleKeyboardNoteOn,
      onNoteOff: handleKeyboardNoteOff,
      onOctaveChange: handleOctaveChange
    });

    var knobs = {};

    // -------------------------------------------------------------------------
    // 4. Safe First-Interaction AudioContext Unlock
    // -------------------------------------------------------------------------
    function updateAudioStatusUI() {
      var isOnline = Boolean(audioCtx && audioCtx.state === 'running');

      if (elAudioLed) {
        elAudioLed.classList.toggle('is-lit', isOnline);
        elAudioLed.classList.toggle('is-green', isOnline);
      }
      if (elAudioStatusText) {
        if (isOnline) {
          elAudioStatusText.textContent = 'AUDIO ENGINE ONLINE';
        } else if (audioCtx) {
          elAudioStatusText.textContent = 'AUDIO ENGINE ARMING...';
        } else {
          elAudioStatusText.textContent = 'STANDBY \u00B7 CLICK TO ARM AUDIO';
        }
      }
      if (visualizer) {
        visualizer.setTelemetry({ audioReady: isOnline });
      }
      if (isOnline && globalUnlockBound) {
        unbindGlobalAudioUnlock();
      }
    }

    function ensureAudioUnlocked() {
      var AudioCtxCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtxCtor) {
        return null;
      }

      if (!audioCtx) {
        audioCtx = new AudioCtxCtor();
        audioBus = TR808.createAudioBus(audioCtx);
        audioBus.setMasterVolume(masterVolumeNorm);

        drumEngine = new TR808.DrumEngine(audioCtx, audioBus.input);
        synthEngine = new TR808.SynthEngine(audioCtx, audioBus.input);

        // Attach audio first, then apply live synthParams cache so any pre-unlock
        // knob tweaks override the deferred preset patch cleanly.
        sequencer.attachAudio(audioCtx, drumEngine, synthEngine);
        synthEngine.setPatch(synthParams);
        visualizer.attachAnalyser(audioBus.analyser);

        if ('onstatechange' in audioCtx) {
          audioCtx.onstatechange = function () {
            updateAudioStatusUI();
          };
        }
      }

      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        try {
          var resumePromise = audioCtx.resume();
          if (resumePromise && typeof resumePromise.then === 'function') {
            resumePromise.then(updateAudioStatusUI, function () {
              updateAudioStatusUI();
            });
          }
        } catch (_) {
          // Safeguard if called before a trusted user activation
        }
      }

      updateAudioStatusUI();
      return audioCtx;
    }

    function onGlobalUnlockGesture() {
      ensureAudioUnlocked();
    }

    function bindGlobalAudioUnlock() {
      if (globalUnlockBound) return;
      globalUnlockBound = true;
      window.addEventListener('pointerdown', onGlobalUnlockGesture, { capture: true });
      window.addEventListener('keydown', onGlobalUnlockGesture, { capture: true });
      window.addEventListener('click', onGlobalUnlockGesture, { capture: true });
    }

    function unbindGlobalAudioUnlock() {
      if (!globalUnlockBound) return;
      globalUnlockBound = false;
      window.removeEventListener('pointerdown', onGlobalUnlockGesture, { capture: true });
      window.removeEventListener('keydown', onGlobalUnlockGesture, { capture: true });
      window.removeEventListener('click', onGlobalUnlockGesture, { capture: true });
    }

    // -------------------------------------------------------------------------
    // 5. Rotary Knobs Initialization
    // -------------------------------------------------------------------------
    function applySynthParam(name, val) {
      synthParams[name] = val;
      if (synthEngine) {
        synthEngine.setParam(name, val);
      }
      if (name === 'waveform') {
        visualizer.setTelemetry({ waveform: val });
      } else if (name === 'cutoff') {
        visualizer.setTelemetry({ cutoff: val });
      } else if (name === 'resonance') {
        visualizer.setTelemetry({ resonance: val });
      }
    }

    function initKnobs() {
      knobs.bpm = new TR808.RotaryKnob(document.getElementById('knob-bpm'), {
        id: 'bpm',
        label: 'BPM',
        min: 60,
        max: 180,
        step: 1,
        value: sequencer.bpm,
        defaultValue: 92,
        color: 'orange',
        size: 'md',
        onChange: function (val) {
          var bpm = sequencer.setBpm(val);
          if (elBpmReadout) elBpmReadout.textContent = String(bpm);
          visualizer.setTelemetry({ bpm: bpm });
        }
      });

      knobs.swing = new TR808.RotaryKnob(document.getElementById('knob-swing'), {
        id: 'swing',
        label: 'SWING',
        min: 0,
        max: 70,
        step: 1,
        value: sequencer.swing,
        defaultValue: 18,
        unit: '%',
        color: 'yellow',
        size: 'md',
        onChange: function (val) {
          var swing = sequencer.setSwing(val);
          visualizer.setTelemetry({ swing: swing });
        }
      });

      knobs.master = new TR808.RotaryKnob(document.getElementById('knob-master'), {
        id: 'master',
        label: 'MASTER',
        min: 0,
        max: 100,
        step: 1,
        value: 85,
        defaultValue: 85,
        unit: '%',
        color: 'red',
        size: 'md',
        onChange: function (val) {
          masterVolumeNorm = val / 100;
          if (audioBus) {
            audioBus.setMasterVolume(masterVolumeNorm);
          }
        }
      });

      knobs.cutoff = new TR808.RotaryKnob(document.getElementById('knob-cutoff'), {
        id: 'cutoff',
        label: 'CUTOFF',
        min: 60,
        max: 12000,
        scale: 'log',
        value: synthParams.cutoff,
        defaultValue: 1400,
        unit: 'Hz',
        color: 'orange',
        size: 'md',
        onChange: function (val) {
          applySynthParam('cutoff', val);
        }
      });

      knobs.resonance = new TR808.RotaryKnob(document.getElementById('knob-resonance'), {
        id: 'resonance',
        label: 'RES',
        min: 0.5,
        max: 22,
        value: synthParams.resonance,
        defaultValue: 5.5,
        color: 'red',
        size: 'md',
        formatValue: function (v) {
          return v.toFixed(1);
        },
        onChange: function (val) {
          applySynthParam('resonance', val);
        }
      });

      knobs.filterEnv = new TR808.RotaryKnob(document.getElementById('knob-filter-env'), {
        id: 'filter-env',
        label: 'ENV MOD',
        min: 0,
        max: 100,
        step: 1,
        value: Math.round(synthParams.filterEnv * 100),
        defaultValue: 45,
        unit: '%',
        color: 'yellow',
        size: 'md',
        onChange: function (val) {
          applySynthParam('filterEnv', val / 100);
        }
      });

      knobs.attack = new TR808.RotaryKnob(document.getElementById('knob-attack'), {
        id: 'attack',
        label: 'ATTACK',
        min: 0.002,
        max: 1.5,
        scale: 'log',
        value: synthParams.attack,
        defaultValue: 0.008,
        color: 'amber',
        size: 'sm',
        formatValue: formatTimeParam,
        onChange: function (val) {
          applySynthParam('attack', val);
        }
      });

      knobs.decay = new TR808.RotaryKnob(document.getElementById('knob-decay'), {
        id: 'decay',
        label: 'DECAY',
        min: 0.02,
        max: 2.0,
        scale: 'log',
        value: synthParams.decay,
        defaultValue: 0.24,
        color: 'amber',
        size: 'sm',
        formatValue: formatTimeParam,
        onChange: function (val) {
          applySynthParam('decay', val);
        }
      });

      knobs.sustain = new TR808.RotaryKnob(document.getElementById('knob-sustain'), {
        id: 'sustain',
        label: 'SUSTAIN',
        min: 0,
        max: 100,
        step: 1,
        value: Math.round(synthParams.sustain * 100),
        defaultValue: 38,
        unit: '%',
        color: 'green',
        size: 'sm',
        onChange: function (val) {
          applySynthParam('sustain', val / 100);
        }
      });

      knobs.release = new TR808.RotaryKnob(document.getElementById('knob-release'), {
        id: 'release',
        label: 'RELEASE',
        min: 0.02,
        max: 2.5,
        scale: 'log',
        value: synthParams.release,
        defaultValue: 0.18,
        color: 'cream',
        size: 'sm',
        formatValue: formatTimeParam,
        onChange: function (val) {
          applySynthParam('release', val);
        }
      });
    }

    // -------------------------------------------------------------------------
    // 6. Build Dynamic DOM: Presets, Step Headers & 7x16 Sequencer Matrix
    // -------------------------------------------------------------------------
    function buildPresetsDOM() {
      if (!elPresetGrid || !Array.isArray(TR808.PRESETS)) return;
      elPresetGrid.innerHTML = '';
      presetBtnsById = {};

      for (var i = 0; i < TR808.PRESETS.length; i++) {
        (function (preset, index) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'preset-btn';
          btn.dataset.presetId = preset.id;
          btn.setAttribute('aria-pressed', 'false');

          var led = document.createElement('span');
          led.className = 'led-dot';
          led.setAttribute('aria-hidden', 'true');

          var num = document.createElement('span');
          num.className = 'preset-num';
          num.textContent = pad2(index + 1);

          var name = document.createElement('span');
          name.className = 'preset-name';
          name.textContent = preset.name;

          var meta = document.createElement('span');
          meta.className = 'preset-bpm';
          meta.textContent = preset.bpm + ' BPM';

          btn.appendChild(led);
          btn.appendChild(num);
          btn.appendChild(name);
          btn.appendChild(meta);

          btn.addEventListener('click', function () {
            ensureAudioUnlocked();
            loadPreset(preset.id);
          });

          elPresetGrid.appendChild(btn);
          presetBtnsById[preset.id] = btn;
        })(TR808.PRESETS[i], i);
      }
    }

    function buildSequencerDOM() {
      var i, s;

      // 16 step number headers grouped by classic TR-808 4-step colors
      if (elSeqStepsHeader) {
        elSeqStepsHeader.innerHTML = '';
        headerStepEls = [];
        for (s = 0; s < NUM_STEPS; s++) {
          var cell = document.createElement('div');
          cell.className = 'step-hdr ' + getStepGroupClass(s) + (s % 4 === 0 ? ' is-beat-start' : '');
          cell.dataset.step = String(s);

          var pip = document.createElement('span');
          pip.className = 'step-led';

          var lbl = document.createElement('span');
          lbl.className = 'step-num';
          lbl.textContent = pad2(s + 1);

          cell.appendChild(pip);
          cell.appendChild(lbl);
          elSeqStepsHeader.appendChild(cell);
          headerStepEls.push(cell);
        }
      }

      // 7 track rows x 16 step pads
      if (!elSeqMatrix) return;
      elSeqMatrix.innerHTML = '';
      var tracks = sequencer.tracks;

      for (i = 0; i < tracks.length; i++) {
        (function (track) {
          var isBass = track.id === 'bass';
          var row = document.createElement('div');
          row.className = 'seq-row track-row' + (isBass ? ' is-bass-track' : '');
          row.dataset.track = track.id;
          row.dataset.trackId = track.id;
          row.dataset.trackType = track.type;
          row.setAttribute('role', 'row');
          if (track.color) {
            row.style.setProperty('--track-color', track.color);
          }

          // Left Track Controls Column
          var controls = document.createElement('div');
          controls.className = 'track-controls';

          var auditionBtn = document.createElement('button');
          auditionBtn.type = 'button';
          auditionBtn.className = 'track-audition';
          auditionBtn.dataset.track = track.id;
          auditionBtn.title = 'Preview ' + track.name;

          var colorBar = document.createElement('span');
          colorBar.className = 'track-color-bar';
          colorBar.setAttribute('aria-hidden', 'true');

          var badge = document.createElement('span');
          badge.className = 'track-short';
          badge.textContent = track.short;

          var nameSpan = document.createElement('span');
          nameSpan.className = 'track-name';
          nameSpan.textContent = track.name;

          auditionBtn.appendChild(colorBar);
          auditionBtn.appendChild(badge);
          auditionBtn.appendChild(nameSpan);

          auditionBtn.addEventListener('click', function () {
            auditionTrack(track.id);
          });

          var mixGroup = document.createElement('div');
          mixGroup.className = 'track-ms-btns';

          var btnMute = document.createElement('button');
          btnMute.type = 'button';
          btnMute.className = 'ms-btn btn-mute';
          btnMute.dataset.track = track.id;
          btnMute.textContent = 'M';
          btnMute.title = 'Mute ' + track.name;
          btnMute.setAttribute('aria-pressed', 'false');
          btnMute.addEventListener('click', function () {
            sequencer.toggleTrackMute(track.id);
            syncTrackMixerUI();
          });

          var btnSolo = document.createElement('button');
          btnSolo.type = 'button';
          btnSolo.className = 'ms-btn btn-solo';
          btnSolo.dataset.track = track.id;
          btnSolo.textContent = 'S';
          btnSolo.title = 'Solo ' + track.name;
          btnSolo.setAttribute('aria-pressed', 'false');
          btnSolo.addEventListener('click', function () {
            sequencer.toggleTrackSolo(track.id);
            syncTrackMixerUI();
          });

          var slider = document.createElement('input');
          slider.type = 'range';
          slider.className = 'track-vol-slider';
          slider.dataset.track = track.id;
          slider.min = '0';
          slider.max = '1.2';
          slider.step = '0.01';
          slider.value = String(sequencer.trackState[track.id].volume);
          slider.title = track.name + ' Volume';
          slider.setAttribute('aria-label', track.name + ' volume');
          slider.addEventListener('input', function () {
            sequencer.setTrackVolume(track.id, parseFloat(slider.value));
          });

          mixGroup.appendChild(btnMute);
          mixGroup.appendChild(btnSolo);

          controls.appendChild(auditionBtn);
          controls.appendChild(mixGroup);
          controls.appendChild(slider);
          row.appendChild(controls);

          // Right 16-Step Pads Row
          var stepsWrap = document.createElement('div');
          stepsWrap.className = 'step-row';
          padElsByTrack[track.id] = [];

          for (var stepIdx = 0; stepIdx < NUM_STEPS; stepIdx++) {
            (function (step) {
              var pad = document.createElement('button');
              pad.type = 'button';
              pad.className = 'step-pad ' + getStepGroupClass(step) + (step % 4 === 0 ? ' is-beat-start' : '');
              pad.dataset.track = track.id;
              pad.dataset.step = String(step);
              pad.dataset.state = '0';
              pad.setAttribute('aria-pressed', 'false');
              pad.setAttribute('aria-label', track.name + ' step ' + (step + 1));
              pad.title = isBass
                ? track.name + ' Step ' + (step + 1) + ' — Click: toggle, Shift+Click: accent, Wheel: pitch'
                : track.name + ' Step ' + (step + 1) + ' — Click: toggle, Shift+Click: accent';

              var led = document.createElement('span');
              led.className = 'step-pad-led';
              led.setAttribute('aria-hidden', 'true');
              pad.appendChild(led);

              if (isBass) {
                var noteLbl = document.createElement('span');
                noteLbl.className = 'step-pad-note';
                noteLbl.textContent = formatNote(sequencer.pattern.bassNotes[step]);
                pad.appendChild(noteLbl);
                bassNoteLabelEls[step] = noteLbl;

                pad.addEventListener('wheel', function (e) {
                  if (e.deltaY === 0) return;
                  e.preventDefault();
                  var delta = e.deltaY < 0 ? 1 : -1;
                  if (e.shiftKey) delta *= 12;
                  var nextMidi = sequencer.nudgeBassNote(step, delta);
                  if (nextMidi !== null) {
                    updateBassPadNoteUI(step, nextMidi);
                    selectBassStep(step);
                    if (!sequencer.isPlaying) {
                      auditionBassStep(step, sequencer.pattern.steps.bass[step] >= 2);
                    }
                  }
                }, { passive: false });
              }

              pad.addEventListener('click', function (e) {
                ensureAudioUnlocked();
                var val = e.shiftKey
                  ? sequencer.cycleStepAccent(track.id, step)
                  : sequencer.toggleStep(track.id, step);

                updateSingleStepPadUI(track.id, step, val);

                if (isBass) {
                  selectBassStep(step);
                  if (!sequencer.isPlaying && val > 0) {
                    auditionBassStep(step, val >= 2);
                  }
                }
              });

              stepsWrap.appendChild(pad);
              padElsByTrack[track.id].push(pad);
              padCols[step].push(pad);
            })(stepIdx);
          }

          row.appendChild(stepsWrap);
          elSeqMatrix.appendChild(row);

          rowElsByTrack[track.id] = row;
          muteBtnByTrack[track.id] = btnMute;
          soloBtnByTrack[track.id] = btnSolo;
          volSliderByTrack[track.id] = slider;
          auditionBtnByTrack[track.id] = auditionBtn;
        })(tracks[i]);
      }
    }

    // -------------------------------------------------------------------------
    // 7. Audition & Visual Feedback Helpers
    // -------------------------------------------------------------------------
    function flashTrackAudition(trackId, durationMs) {
      var btn = auditionBtnByTrack[trackId];
      if (!btn) return;
      btn.classList.add('is-triggered');
      if (triggerFlashTimers[trackId]) {
        clearTimeout(triggerFlashTimers[trackId]);
      }
      triggerFlashTimers[trackId] = setTimeout(function () {
        btn.classList.remove('is-triggered');
        triggerFlashTimers[trackId] = null;
      }, durationMs || 150);
    }

    function auditionTrack(trackId) {
      ensureAudioUnlocked();
      flashTrackAudition(trackId, 160);

      if (!audioCtx) return;
      var st = sequencer.trackState[trackId];
      var gain = st ? Math.max(0.25, st.volume) : 0.85;

      if (trackId === 'bass') {
        auditionBassStep(selectedBassStep, false);
        return;
      }

      if (drumEngine) {
        drumEngine.trigger(trackId, audioCtx.currentTime, 1.0, gain);
      }
    }

    function auditionBassStep(step, isAccent) {
      ensureAudioUnlocked();
      if (!audioCtx || !synthEngine) return;

      var midi = sequencer.pattern.bassNotes[step];
      var st = sequencer.trackState.bass;
      var gain = st ? Math.max(0.25, st.volume) : 0.85;
      synthEngine.triggerStep(
        midi,
        audioCtx.currentTime,
        0.18,
        isAccent ? 1.08 : 0.92,
        Boolean(isAccent),
        gain
      );
      flashTrackAudition('bass', 150);
      highlightSeqBassNote(midi, 180);
    }

    function clearSeqKeyboardHighlight() {
      if (seqHighlightTimer) {
        clearTimeout(seqHighlightTimer);
        seqHighlightTimer = null;
      }
      if (seqHighlightedMidi !== null) {
        keyboard.highlightNote(seqHighlightedMidi, false);
        seqHighlightedMidi = null;
      }
      if (heldLiveNotes.length === 0) {
        visualizer.setTelemetry({ activeNote: '---' });
      }
    }

    function highlightSeqBassNote(midi, durationMs) {
      if (seqHighlightTimer) {
        clearTimeout(seqHighlightTimer);
        seqHighlightTimer = null;
      }
      if (seqHighlightedMidi !== null && seqHighlightedMidi !== midi) {
        keyboard.highlightNote(seqHighlightedMidi, false);
      }
      seqHighlightedMidi = midi;
      keyboard.highlightNote(midi, true);

      if (heldLiveNotes.length === 0) {
        visualizer.setTelemetry({ activeNote: formatNote(midi) });
      }

      seqHighlightTimer = setTimeout(function () {
        if (seqHighlightedMidi !== null) {
          keyboard.highlightNote(seqHighlightedMidi, false);
          seqHighlightedMidi = null;
        }
        seqHighlightTimer = null;
        if (heldLiveNotes.length === 0) {
          visualizer.setTelemetry({ activeNote: '---' });
        }
      }, durationMs || 140);
    }

    // -------------------------------------------------------------------------
    // 8. UI Sync Helpers
    // -------------------------------------------------------------------------
    function updateSingleStepPadUI(trackId, step, val) {
      var pads = padElsByTrack[trackId];
      if (!pads || !pads[step]) return;
      var pad = pads[step];
      var isOn = val > 0;
      var isAccent = val >= 2;
      pad.classList.toggle('is-on', isOn);
      pad.classList.toggle('is-accent', isAccent);
      pad.dataset.state = String(val);
      pad.setAttribute('aria-pressed', isOn ? 'true' : 'false');
    }

    function updateBassPadNoteUI(step, midi) {
      if (bassNoteLabelEls[step]) {
        bassNoteLabelEls[step].textContent = formatNote(midi);
      }
      if (step === selectedBassStep && elBassSelectedNote) {
        elBassSelectedNote.textContent = formatNote(midi);
      }
    }

    function syncMatrixUI() {
      var tracks = sequencer.tracks;
      for (var i = 0; i < tracks.length; i++) {
        var tid = tracks[i].id;
        var rowSteps = sequencer.pattern.steps[tid];
        for (var s = 0; s < NUM_STEPS; s++) {
          updateSingleStepPadUI(tid, s, rowSteps[s]);
        }
      }
      for (var b = 0; b < NUM_STEPS; b++) {
        if (bassNoteLabelEls[b]) {
          bassNoteLabelEls[b].textContent = formatNote(sequencer.pattern.bassNotes[b]);
        }
      }
    }

    function syncTrackMixerUI() {
      var tracks = sequencer.tracks;
      var anySolo = false;
      var i;
      for (i = 0; i < tracks.length; i++) {
        if (sequencer.trackState[tracks[i].id].solo) {
          anySolo = true;
          break;
        }
      }

      for (i = 0; i < tracks.length; i++) {
        var tid = tracks[i].id;
        var st = sequencer.trackState[tid];
        var effectivelyMuted = st.muted || (anySolo && !st.solo);

        if (muteBtnByTrack[tid]) {
          muteBtnByTrack[tid].classList.toggle('is-active', st.muted);
          muteBtnByTrack[tid].setAttribute('aria-pressed', st.muted ? 'true' : 'false');
        }
        if (soloBtnByTrack[tid]) {
          soloBtnByTrack[tid].classList.toggle('is-active', st.solo);
          soloBtnByTrack[tid].setAttribute('aria-pressed', st.solo ? 'true' : 'false');
        }
        if (rowElsByTrack[tid]) {
          rowElsByTrack[tid].classList.toggle('is-muted', effectivelyMuted);
          rowElsByTrack[tid].classList.toggle('is-solo', st.solo);
        }
        if (volSliderByTrack[tid]) {
          volSliderByTrack[tid].value = String(st.volume);
        }
      }
    }

    function syncPresetButtonsUI() {
      var activeId = sequencer.activePresetId;
      var ids = Object.keys(presetBtnsById);
      for (var i = 0; i < ids.length; i++) {
        var id = ids[i];
        var isActive = id === activeId;
        presetBtnsById[id].classList.toggle('is-active', isActive);
        presetBtnsById[id].setAttribute('aria-pressed', isActive ? 'true' : 'false');
      }
    }

    function syncWaveformUI() {
      var currentWf = synthParams.waveform;
      for (var i = 0; i < waveformBtns.length; i++) {
        var btn = waveformBtns[i];
        var active = btn.dataset.waveform === currentWf;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    }

    function syncSynthKnobsUI() {
      knobs.cutoff.setValue(synthParams.cutoff, false);
      knobs.cutoff.defaultValue = knobs.cutoff.getValue();

      knobs.resonance.setValue(synthParams.resonance, false);
      knobs.resonance.defaultValue = knobs.resonance.getValue();

      knobs.filterEnv.setValue(Math.round(synthParams.filterEnv * 100), false);
      knobs.filterEnv.defaultValue = knobs.filterEnv.getValue();

      knobs.attack.setValue(synthParams.attack, false);
      knobs.attack.defaultValue = knobs.attack.getValue();

      knobs.decay.setValue(synthParams.decay, false);
      knobs.decay.defaultValue = knobs.decay.getValue();

      knobs.sustain.setValue(Math.round(synthParams.sustain * 100), false);
      knobs.sustain.defaultValue = knobs.sustain.getValue();

      knobs.release.setValue(synthParams.release, false);
      knobs.release.defaultValue = knobs.release.getValue();

      syncWaveformUI();
    }

    function syncTransportUI() {
      var playing = sequencer.isPlaying;
      if (elBtnPlay) {
        elBtnPlay.classList.toggle('is-playing', playing);
        elBtnPlay.setAttribute('aria-pressed', playing ? 'true' : 'false');
      }
      if (elPlayLed) {
        elPlayLed.classList.toggle('is-lit', playing);
        elPlayLed.classList.toggle('is-green', playing);
      }
      if (elPlayLabel) {
        elPlayLabel.textContent = playing ? 'STOP' : 'START';
      }
      if (elBpmReadout) {
        elBpmReadout.textContent = String(sequencer.bpm);
      }
      visualizer.setTelemetry({
        bpm: sequencer.bpm,
        swing: sequencer.swing,
        isPlaying: playing
      });
    }

    function selectBassStep(step) {
      var idx = Math.max(0, Math.min(NUM_STEPS - 1, Math.round(Number(step) || 0)));
      var bassPads = padElsByTrack.bass;
      if (bassPads) {
        if (bassPads[selectedBassStep]) {
          bassPads[selectedBassStep].classList.remove('is-selected-bass');
        }
        if (bassPads[idx]) {
          bassPads[idx].classList.add('is-selected-bass');
        }
      }
      selectedBassStep = idx;
      syncBassTunerUI();
      return selectedBassStep;
    }

    function syncBassTunerUI() {
      if (elBassSelectedStep) {
        elBassSelectedStep.textContent = 'STEP ' + pad2(selectedBassStep + 1);
      }
      if (elBassSelectedNote) {
        elBassSelectedNote.textContent = formatNote(sequencer.pattern.bassNotes[selectedBassStep]);
      }
    }

    function loadPreset(idOrIndex) {
      var preset = sequencer.loadPreset(idOrIndex);
      if (!preset) return null;

      if (preset.synthPatch && typeof preset.synthPatch === 'object') {
        var patchKeys = Object.keys(preset.synthPatch);
        for (var i = 0; i < patchKeys.length; i++) {
          var key = patchKeys[i];
          synthParams[key] = preset.synthPatch[key];
        }
        if (synthEngine) {
          synthEngine.setPatch(synthParams);
        }
      }

      knobs.bpm.setValue(sequencer.bpm, false);
      knobs.bpm.defaultValue = sequencer.bpm;
      knobs.swing.setValue(sequencer.swing, false);
      knobs.swing.defaultValue = sequencer.swing;

      syncTransportUI();
      syncSynthKnobsUI();
      syncPresetButtonsUI();
      syncTrackMixerUI();
      syncMatrixUI();
      selectBassStep(selectedBassStep);

      visualizer.setTelemetry({
        presetName: preset.name,
        bpm: sequencer.bpm,
        swing: sequencer.swing,
        waveform: synthParams.waveform,
        cutoff: synthParams.cutoff,
        resonance: synthParams.resonance
      });

      return preset;
    }

    // -------------------------------------------------------------------------
    // 9. Transport, Tap Tempo, Waveform, OLED & Keyboard Handlers
    // -------------------------------------------------------------------------
    function togglePlayback() {
      ensureAudioUnlocked();
      var playing = sequencer.togglePlay();
      if (!playing) {
        renderPlayhead(-1);
        clearSeqKeyboardHighlight();
      }
      syncTransportUI();
      return playing;
    }

    function handleTapTempo() {
      ensureAudioUnlocked();
      var now = typeof performance !== 'undefined' ? performance.now() : Date.now();

      if (tapTimestamps.length > 0 && (now - tapTimestamps[tapTimestamps.length - 1]) > TAP_TIMEOUT_MS) {
        tapTimestamps = [];
      }

      tapTimestamps.push(now);
      if (tapTimestamps.length > MAX_TAP_TIMESTAMPS) {
        tapTimestamps.shift();
      }

      if (elBtnTap) {
        elBtnTap.classList.add('is-tapped');
        if (tapFlashTimer) clearTimeout(tapFlashTimer);
        tapFlashTimer = setTimeout(function () {
          elBtnTap.classList.remove('is-tapped');
          tapFlashTimer = null;
        }, 120);
      }

      if (tapTimestamps.length >= 2) {
        var sumIntervals = 0;
        var count = tapTimestamps.length - 1;
        for (var i = 1; i < tapTimestamps.length; i++) {
          sumIntervals += tapTimestamps[i] - tapTimestamps[i - 1];
        }
        var avgMs = sumIntervals / count;
        if (avgMs > 0) {
          var bpm = sequencer.setBpm(Math.round(60000 / avgMs));
          knobs.bpm.setValue(bpm, false);
          if (elBpmReadout) elBpmReadout.textContent = String(bpm);
          visualizer.setTelemetry({ bpm: bpm });
        }
      }
    }

    function handleKeyboardNoteOn(midi, noteName) {
      ensureAudioUnlocked();

      var existingIdx = heldLiveNotes.indexOf(midi);
      if (existingIdx !== -1) {
        heldLiveNotes.splice(existingIdx, 1);
      }
      heldLiveNotes.push(midi);

      if (synthEngine && audioCtx) {
        synthEngine.noteOn(midi, audioCtx.currentTime, 0.88);
      }

      var label = noteName || formatNote(midi);
      if (elLiveNoteReadout) {
        elLiveNoteReadout.textContent = label;
      }
      visualizer.setTelemetry({ activeNote: label });
    }

    function handleKeyboardNoteOff(midi) {
      var idx = heldLiveNotes.indexOf(midi);
      if (idx !== -1) {
        heldLiveNotes.splice(idx, 1);
      }

      if (synthEngine && audioCtx) {
        synthEngine.noteOff(midi, audioCtx.currentTime);
      }

      var nextLabel = heldLiveNotes.length > 0
        ? formatNote(heldLiveNotes[heldLiveNotes.length - 1])
        : '---';

      if (elLiveNoteReadout) {
        elLiveNoteReadout.textContent = nextLabel;
      }
      visualizer.setTelemetry({ activeNote: nextLabel });
    }

    function handleOctaveChange(oct) {
      if (elOctaveReadout) {
        elOctaveReadout.textContent = 'C' + oct + '\u2013C' + (oct + 2);
      }
      if (elBtnOctDown) {
        elBtnOctDown.disabled = oct <= TR808.SynthKeyboard.MIN_OCTAVE;
      }
      if (elBtnOctUp) {
        elBtnOctUp.disabled = oct >= TR808.SynthKeyboard.MAX_OCTAVE;
      }
    }

    function bindControls() {
      // Transport Play / Stop & Tap Tempo
      if (elBtnPlay) {
        elBtnPlay.addEventListener('click', function () {
          togglePlayback();
        });
      }

      if (elBtnTap) {
        elBtnTap.addEventListener('click', handleTapTempo);
      }

      // Spacebar clean toggle (preventDefault avoids double-firing focused buttons)
      window.addEventListener('keydown', function (e) {
        if (!e || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.code === 'Space' || e.key === ' ') {
          if (isTextInputElement(document.activeElement)) return;
          e.preventDefault();
          togglePlayback();
        }
      });

      // OLED Mode Micro-Switches
      oledModeBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var mode = btn.dataset.oledMode;
          visualizer.setMode(mode);
          oledModeBtns.forEach(function (b) {
            var active = b === btn;
            b.classList.toggle('is-active', active);
            b.setAttribute('aria-pressed', active ? 'true' : 'false');
          });
        });
      });

      // OLED Theme Micro-Switches
      oledThemeBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var theme = btn.dataset.oledTheme;
          visualizer.setTheme(theme);
          if (elOledConsole) {
            elOledConsole.dataset.oledTheme = theme;
          }
          oledThemeBtns.forEach(function (b) {
            var active = b === btn;
            b.classList.toggle('is-active', active);
            b.setAttribute('aria-pressed', active ? 'true' : 'false');
          });
        });
      });

      // Synth Waveform Selector Buttons
      waveformBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          ensureAudioUnlocked();
          var wf = btn.dataset.waveform;
          if (!wf) return;
          applySynthParam('waveform', wf);
          syncWaveformUI();
        });
      });

      // Randomize & Clear Pattern Buttons
      if (elBtnRandom) {
        elBtnRandom.addEventListener('click', function () {
          ensureAudioUnlocked();
          sequencer.randomizePattern();
          syncMatrixUI();
          syncPresetButtonsUI();
          syncBassTunerUI();
          visualizer.setTelemetry({ presetName: 'RANDOM GROOVE' });
        });
      }

      if (elBtnClear) {
        elBtnClear.addEventListener('click', function () {
          sequencer.clearPattern();
          syncMatrixUI();
          syncPresetButtonsUI();
          syncBassTunerUI();
          visualizer.setTelemetry({ presetName: 'EMPTY PATTERN' });
        });
      }

      // Acid Bass Step Tuner Buttons
      function bindBassNudge(btn, delta) {
        if (!btn) return;
        btn.addEventListener('click', function () {
          ensureAudioUnlocked();
          var nextMidi = sequencer.nudgeBassNote(selectedBassStep, delta);
          if (nextMidi !== null) {
            updateBassPadNoteUI(selectedBassStep, nextMidi);
            if (!sequencer.isPlaying) {
              auditionBassStep(selectedBassStep, sequencer.pattern.steps.bass[selectedBassStep] >= 2);
            }
          }
        });
      }

      bindBassNudge(elBtnBassOctDown, -12);
      bindBassNudge(elBtnBassDown, -1);
      bindBassNudge(elBtnBassUp, 1);
      bindBassNudge(elBtnBassOctUp, 12);

      // Keyboard Octave Shift Buttons
      if (elBtnOctDown) {
        elBtnOctDown.addEventListener('click', function () {
          keyboard.shiftOctave(-1);
        });
      }
      if (elBtnOctUp) {
        elBtnOctUp.addEventListener('click', function () {
          keyboard.shiftOctave(1);
        });
      }
    }

    // -------------------------------------------------------------------------
    // 10. Unified 60fps Visual Playhead & OLED Render Loop
    // -------------------------------------------------------------------------
    function renderPlayhead(step) {
      if (step === lastRenderedPlayhead) return;

      if (lastRenderedPlayhead >= 0 && lastRenderedPlayhead < NUM_STEPS) {
        if (headerStepEls[lastRenderedPlayhead]) {
          headerStepEls[lastRenderedPlayhead].classList.remove('is-playing-col');
        }
        var prevPads = padCols[lastRenderedPlayhead];
        for (var i = 0; i < prevPads.length; i++) {
          prevPads[i].classList.remove('is-playing-col');
        }
      }

      lastRenderedPlayhead = step;

      if (step >= 0 && step < NUM_STEPS) {
        if (headerStepEls[step]) {
          headerStepEls[step].classList.add('is-playing-col');
        }
        var nextPads = padCols[step];
        for (var j = 0; j < nextPads.length; j++) {
          nextPads[j].classList.add('is-playing-col');
        }
      }
    }

    function handleStepVisual(step) {
      if (step < 0 || step >= NUM_STEPS) {
        clearSeqKeyboardHighlight();
        return;
      }

      // Pulse active tracks subtly on their track badge/audition button
      var tracks = sequencer.tracks;
      for (var i = 0; i < tracks.length; i++) {
        var tid = tracks[i].id;
        if (sequencer.pattern.steps[tid][step] > 0 && sequencer.getEffectiveTrackGain(tid) > 0.0001) {
          flashTrackAudition(tid, 95);
        }
      }

      // Briefly highlight active sequencer bass note on the mini keyboard
      var bassStepVal = sequencer.pattern.steps.bass ? sequencer.pattern.steps.bass[step] : 0;
      if (bassStepVal > 0 && sequencer.getEffectiveTrackGain('bass') > 0.0001) {
        var midi = sequencer.pattern.bassNotes[step];
        var gateMs = Math.max(70, Math.round(sequencer.getStepDuration() * (bassStepVal >= 2 ? 850 : 660)));
        highlightSeqBassNote(midi, gateMs);
      }
    }

    function startRenderLoop() {
      if (rafId !== null) return;

      function frame(ts) {
        if (sequencer.isPlaying) {
          var visualStep = sequencer.getVisualStep();
          renderPlayhead(visualStep);
        } else if (lastRenderedPlayhead !== -1) {
          renderPlayhead(-1);
        }

        // Drive OLED from the same single rAF loop (avoid double-drawing if visualizer.start() called externally)
        if (visualizer && !visualizer._running) {
          visualizer.drawFrame(ts);
        }

        rafId = window.requestAnimationFrame(frame);
      }

      rafId = window.requestAnimationFrame(frame);
    }

    // -------------------------------------------------------------------------
    // 11. Boot Sequence
    // -------------------------------------------------------------------------
    initKnobs();
    buildPresetsDOM();
    buildSequencerDOM();
    bindControls();
    bindGlobalAudioUnlock();

    // Load Preset 0 (Classic Hip-Hop) immediately so workstation is ready before Play
    loadPreset(0);
    handleOctaveChange(keyboard.getOctave());
    updateAudioStatusUI();

    // Render initial OLED frame synchronously and launch unified 60fps loop
    visualizer.drawFrame(typeof performance !== 'undefined' ? performance.now() : Date.now());
    startRenderLoop();

    // Expose clean runtime controller API for inspection & automated verification
    TR808.app = {
      getAudioContext: function () { return audioCtx; },
      ensureAudioUnlocked: ensureAudioUnlocked,
      sequencer: sequencer,
      visualizer: visualizer,
      keyboard: keyboard,
      knobs: knobs,
      getSynthEngine: function () { return synthEngine; },
      getDrumEngine: function () { return drumEngine; },
      getAudioBus: function () { return audioBus; },
      loadPreset: loadPreset,
      selectBassStep: selectBassStep
    };

    return TR808.app;
  }

  if (document.getElementById('seq-matrix')) {
    initWorkstation();
  } else {
    document.addEventListener('DOMContentLoaded', initWorkstation, { once: true });
  }
})(window.TR808 = window.TR808 || {});
