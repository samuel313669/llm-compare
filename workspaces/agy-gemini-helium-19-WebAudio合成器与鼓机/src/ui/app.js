/**
 * Main Workstation Application Controller
 * Wires AudioEngine, DrumSynth, AnalogSynth, Presets, Lookahead Sequencer,
 * Rotary Knobs, OLED Oscilloscope/Spectrum, and Polyphonic Piano Keyboard.
 */
TR808.boot = function boot() {
  const P = TR808.Presets;
  const $ = (id) => document.getElementById(id);

  // Core audio & synthesis graph (lazy unlock on first user interaction)
  const engine = TR808.createAudioEngine({ masterVolume: 0.82, drive: 0.14 });
  const drums = TR808.createDrumSynth(engine);
  const synth = TR808.createAnalogSynth(engine);

  // DOM references
  const audioStatusEl = $('audio-status');
  const audioTextEl = audioStatusEl.querySelector('.audio-text');
  const presetBankEl = $('preset-bank');
  const oledScreenEl = $('oled-screen');
  const oledCanvas = $('oled-canvas');
  const oledPresetLabel = $('oled-preset-label');
  const oledBpmLabel = $('oled-bpm-label');
  const oledStatusLabel = $('oled-status-label');
  const stepCounterEl = $('step-counter');
  const synthReadoutEl = $('synth-readout');
  const playBtn = $('play-btn');
  const playLabel = playBtn.querySelector('.play-label');
  const randomBtn = $('random-btn');
  const clearBtn = $('clear-btn');
  const transportKnobsEl = $('transport-knobs');
  const synthKnobsEl = $('synth-knobs');
  const waveformGroupEl = $('waveform-group');
  const stepRulerEl = $('step-ruler');
  const seqGridEl = $('seq-grid');
  const keyboardMountEl = $('keyboard-mount');
  const octDownBtn = $('oct-down');
  const octUpBtn = $('oct-up');
  const octReadoutEl = $('oct-readout');
  const voiceBadgeEl = $('voice-badge');
  const voiceTextEl = voiceBadgeEl.querySelector('.voice-text');

  // Bass popover refs
  const bassPopover = $('bass-popover');
  const popoverTitle = $('popover-title');
  const popoverClose = $('popover-close');
  const popoverNotes = $('popover-notes');
  const popoverAccent = $('popover-accent');
  const popoverSlide = $('popover-slide');
  const popoverDel = $('popover-del');

  let activePresetId = 'hiphop';
  let currentHighlightStep = -1;
  let editingBassStep = -1;
  let bassNoteCursor = 36;
  let unlockBound = true;

  // Element lookup caches for fast zero-allocation step sweeps
  const rulerCells = [];
  const trackRowEls = {};
  const muteBtnEls = {};
  const volSliderEls = {};
  const stepBtnMatrix = {};
  const presetBtnEls = {};
  const knobs = {};

  const oledScope = TR808.createOledScope(oledCanvas, engine, {
    mode: 'both',
    theme: 'green',
    statusText: '',
  });

  function formatHz(v) {
    return v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 1 : 2) + 'k' : Math.round(v) + 'Hz';
  }

  function formatSec(v) {
    return v < 0.1 ? Math.round(v * 1000) + 'ms' : v.toFixed(2) + 's';
  }

  function updateAudioStatusUi(state) {
    const isLive = state === 'running';
    audioStatusEl.classList.toggle('is-live', isLive);
    audioTextEl.textContent = isLive ? 'AUDIO LIVE' : state === 'suspended' ? 'SUSPENDED' : 'STANDBY';
    if (!sequencer.isPlaying()) {
      oledStatusLabel.textContent = isLive ? 'READY' : 'STANDBY';
    }
  }

  engine.onUnlockState(updateAudioStatusUi);

  function safeUnlock() {
    return engine.unlock().then((state) => {
      updateAudioStatusUi(state);
      return state;
    });
  }

  function onFirstGestureUnlock() {
    if (!unlockBound) return;
    unlockBound = false;
    safeUnlock();
  }
  document.addEventListener('pointerdown', onFirstGestureUnlock, { passive: true, once: true });
  document.addEventListener('keydown', onFirstGestureUnlock, { passive: true, once: true });

  function updateOledLabels() {
    const preset = P.getPresetById(activePresetId);
    oledPresetLabel.textContent = preset ? preset.name.toUpperCase() : 'CUSTOM PATTERN';
    oledBpmLabel.textContent = `${Math.round(sequencer.getBpm())} BPM · SW ${Math.round(sequencer.getSwing())}%`;
  }

  function updateSynthReadout() {
    const p = synth.getParams();
    const shortWf = p.waveform === 'sawtooth' ? 'SAW' : p.waveform === 'square' ? 'SQR' : 'TRI';
    synthReadoutEl.textContent = `${shortWf} · ${formatHz(p.cutoff)}`;
  }

  function updateWaveformButtons(wf) {
    const btns = waveformGroupEl.querySelectorAll('.wave-btn');
    btns.forEach((btn) => {
      const match = btn.getAttribute('data-wave') === wf;
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
  }

  function setPlayheadVisual(stepIndex) {
    if (currentHighlightStep === stepIndex) return;
    if (currentHighlightStep >= 0 && currentHighlightStep < 16) {
      rulerCells[currentHighlightStep].classList.remove('is-current');
      P.TRACKS.forEach((t) => {
        stepBtnMatrix[t.id][currentHighlightStep].classList.remove('is-current');
      });
    }
    currentHighlightStep = stepIndex;
    if (stepIndex >= 0 && stepIndex < 16) {
      rulerCells[stepIndex].classList.add('is-current');
      P.TRACKS.forEach((t) => {
        stepBtnMatrix[t.id][stepIndex].classList.add('is-current');
      });
      stepCounterEl.textContent = `STEP ${String(stepIndex + 1).padStart(2, '0')}/16`;
    } else {
      stepCounterEl.textContent = 'STEP --/16';
    }
  }

  // Sequencer
  const sequencer = TR808.createSequencer({
    engine,
    drums,
    synth,
    onStep: (stepIdx) => {
      setPlayheadVisual(stepIdx);
    },
    onPlayStateChange: (playing) => {
      playBtn.classList.toggle('is-playing', playing);
      playBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
      playLabel.textContent = playing ? 'STOP' : 'PLAY';
      oledStatusLabel.textContent = playing ? 'RUNNING' : engine.getState() === 'running' ? 'READY' : 'STANDBY';
      if (!playing) {
        setPlayheadVisual(-1);
      }
    },
  });

  // Build Preset Bank
  P.PRESETS.forEach((pr, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';
    btn.setAttribute('data-preset', pr.id);
    btn.title = pr.description || pr.name;
    btn.innerHTML =
      `<span class="preset-led"></span>` +
      `<span class="preset-num">0${idx + 1}</span>` +
      `<span class="preset-name">${pr.shortName || pr.name}</span>` +
      `<span class="preset-meta">${pr.bpm} BPM</span>`;
    btn.addEventListener('click', () => {
      safeUnlock();
      applyPreset(pr.id);
    });
    presetBankEl.appendChild(btn);
    presetBtnEls[pr.id] = btn;
  });

  // Build Transport Knobs
  knobs.bpm = TR808.createRotaryKnob(transportKnobsEl, {
    label: 'BPM',
    min: 60,
    max: 180,
    step: 1,
    value: 92,
    defaultValue: 120,
    size: 46,
    accentColor: '#ff5233',
    format: (v) => String(Math.round(v)),
    ariaLabel: 'Tempo BPM',
    onChange: (v) => {
      sequencer.setBpm(v);
      updateOledLabels();
    },
  });

  knobs.swing = TR808.createRotaryKnob(transportKnobsEl, {
    label: 'SWING',
    min: 0,
    max: 75,
    step: 1,
    value: 28,
    defaultValue: 0,
    size: 46,
    accentColor: '#ff8a1f',
    format: (v) => Math.round(v) + '%',
    ariaLabel: 'Swing Amount',
    onChange: (v) => {
      sequencer.setSwing(v);
      updateOledLabels();
    },
  });

  knobs.master = TR808.createRotaryKnob(transportKnobsEl, {
    label: 'MASTER',
    min: 0,
    max: 1.1,
    step: 0.01,
    value: 0.82,
    defaultValue: 0.82,
    size: 46,
    accentColor: '#ece7dc',
    format: (v) => Math.round((v / 1.1) * 100) + '%',
    ariaLabel: 'Master Volume',
    onChange: (v) => engine.setMasterVolume(v),
  });

  knobs.drive = TR808.createRotaryKnob(transportKnobsEl, {
    label: 'DRIVE',
    min: 0.02,
    max: 0.85,
    step: 0.01,
    value: 0.14,
    defaultValue: 0.14,
    size: 46,
    accentColor: '#ffd038',
    format: (v) => Math.round(v * 100) + '%',
    ariaLabel: 'Analog Saturation Drive',
    onChange: (v) => engine.setDrive(v),
  });

  // Build Synth Knobs
  const synthKnobDefs = [
    { key: 'cutoff', label: 'CUTOFF', min: 80, max: 11000, step: 1, value: 480, curve: 'log', color: '#45f298', format: formatHz },
    { key: 'resonance', label: 'RESO', min: 0.5, max: 20, step: 0.1, value: 4.5, curve: 'linear', color: '#45f298', format: (v) => v.toFixed(1) },
    { key: 'envMod', label: 'ENV', min: 0, max: 1, step: 0.01, value: 0.55, curve: 'linear', color: '#45f298', format: (v) => Math.round(v * 100) + '%' },
    { key: 'attack', label: 'ATK', min: 0.002, max: 1.2, step: 0.002, value: 0.008, curve: 'log', color: '#ffb32c', format: formatSec },
    { key: 'decay', label: 'DEC', min: 0.03, max: 1.5, step: 0.005, value: 0.18, curve: 'log', color: '#ffb32c', format: formatSec },
    { key: 'sustain', label: 'SUS', min: 0, max: 1, step: 0.01, value: 0.35, curve: 'linear', color: '#ffb32c', format: (v) => Math.round(v * 100) + '%' },
    { key: 'release', label: 'REL', min: 0.02, max: 2.0, step: 0.005, value: 0.22, curve: 'log', color: '#ffb32c', format: formatSec },
    { key: 'reverb', label: 'VERB', min: 0, max: 0.6, step: 0.01, value: 0.15, curve: 'linear', color: '#8fd9b6', format: (v) => Math.round((v / 0.6) * 100) + '%' },
  ];

  synthKnobDefs.forEach((def) => {
    knobs[def.key] = TR808.createRotaryKnob(synthKnobsEl, {
      label: def.label,
      min: def.min,
      max: def.max,
      step: def.step,
      value: def.value,
      defaultValue: def.value,
      curve: def.curve,
      size: 46,
      accentColor: def.color,
      format: def.format,
      ariaLabel: `Synth ${def.label}`,
      onChange: (val) => {
        synth.setParam(def.key, val);
        updateSynthReadout();
      },
    });
  });

  // Waveform selector
  waveformGroupEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.wave-btn');
    if (!btn) return;
    safeUnlock();
    const wf = btn.getAttribute('data-wave');
    synth.setWaveform(wf);
    updateWaveformButtons(wf);
    updateSynthReadout();
  });

  // Build 16-Step Ruler grouped in 4s
  for (let grp = 0; grp < 4; grp++) {
    const gEl = document.createElement('div');
    gEl.className = 'beat-group';
    for (let s = 0; s < 4; s++) {
      const idx = grp * 4 + s;
      const cell = document.createElement('div');
      cell.className = `ruler-cell grp-${grp}`;
      cell.textContent = String(idx + 1).padStart(2, '0');
      gEl.appendChild(cell);
      rulerCells.push(cell);
    }
    stepRulerEl.appendChild(gEl);
  }

  // Build 7×16 Sequencer Grid
  function renderStepButton(trackId, stepIdx, val) {
    const btn = stepBtnMatrix[trackId][stepIdx];
    const isBass = trackId === 'bass';
    btn.classList.remove('is-on', 'is-accent', 'is-slide');
    const noteSpan = btn.querySelector('.step-note');
    if (isBass) {
      const active = !!(val && typeof val === 'object');
      btn.classList.toggle('is-on', active);
      btn.classList.toggle('is-accent', active && !!val.accent);
      btn.classList.toggle('is-slide', active && !!val.slide);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (active) {
        noteSpan.textContent = P.midiToNoteName(val.note);
        btn.title = `Step ${stepIdx + 1}: ${noteSpan.textContent}${val.accent ? ' · Accent' : ''}${val.slide ? ' · Slide' : ''} (Right-click to edit)`;
      } else {
        noteSpan.textContent = '';
        btn.title = `Step ${stepIdx + 1}: Off (Click to add note)`;
      }
    } else {
      const num = Number(val) || 0;
      btn.classList.toggle('is-on', num > 0);
      btn.classList.toggle('is-accent', num === 2);
      btn.setAttribute('aria-pressed', num > 0 ? 'true' : 'false');
      btn.title = `Step ${stepIdx + 1}: ${num === 2 ? 'Accent' : num === 1 ? 'On' : 'Off'} (Shift+Click for Accent)`;
    }
  }

  function refreshAllSteps() {
    const snap = sequencer.getStateSnapshot();
    P.TRACKS.forEach((track) => {
      const row = snap.steps[track.id];
      for (let i = 0; i < 16; i++) {
        renderStepButton(track.id, i, row[i]);
      }
      const muted = !!snap.mutes[track.id];
      trackRowEls[track.id].classList.toggle('is-muted', muted);
      muteBtnEls[track.id].classList.toggle('is-muted', muted);
      muteBtnEls[track.id].setAttribute('aria-pressed', muted ? 'true' : 'false');
      volSliderEls[track.id].value = String(snap.volumes[track.id]);
    });
  }

  function auditionTrack(trackId) {
    safeUnlock().then(() => {
      const t = engine.ensureContext().currentTime + 0.005;
      if (trackId === 'bass') {
        synth.triggerNote(bassNoteCursor, t, 0.22, 0.9, false, false);
      } else {
        drums.trigger(trackId, t, 0.95);
      }
    });
  }

  P.TRACKS.forEach((track) => {
    const rowEl = document.createElement('div');
    rowEl.className = `track-row${track.type === 'synth' ? ' is-bass' : ''}`;
    rowEl.setAttribute('data-track', track.id);

    const header = document.createElement('div');
    header.className = 'track-header';

    const labelBtn = document.createElement('button');
    labelBtn.type = 'button';
    labelBtn.className = 'track-pad-label';
    labelBtn.title = `Audition ${track.name}`;
    labelBtn.innerHTML =
      `<span class="track-dot" style="--track-color:${track.color}"></span>` +
      `<span class="track-code">${track.label}</span>` +
      `<span class="track-name">${track.name}</span>`;
    labelBtn.addEventListener('click', () => auditionTrack(track.id));

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'mute-btn';
    muteBtn.textContent = 'M';
    muteBtn.title = `Mute ${track.name}`;
    muteBtn.setAttribute('aria-label', `Mute ${track.name}`);
    muteBtn.setAttribute('aria-pressed', 'false');
    muteBtn.addEventListener('click', () => {
      safeUnlock();
      const muted = sequencer.toggleTrackMute(track.id);
      rowEl.classList.toggle('is-muted', muted);
      muteBtn.classList.toggle('is-muted', muted);
      muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    });

    const volSlider = document.createElement('input');
    volSlider.type = 'range';
    volSlider.className = 'track-vol';
    volSlider.min = '0';
    volSlider.max = '1.2';
    volSlider.step = '0.02';
    volSlider.value = '0.85';
    volSlider.setAttribute('aria-label', `${track.name} Volume`);
    volSlider.title = `${track.name} Level`;
    volSlider.addEventListener('input', () => {
      const v = parseFloat(volSlider.value);
      sequencer.setTrackVolume(track.id, v);
    });

    header.appendChild(labelBtn);
    header.appendChild(muteBtn);
    header.appendChild(volSlider);
    rowEl.appendChild(header);

    const stepRow = document.createElement('div');
    stepRow.className = 'step-row';
    stepBtnMatrix[track.id] = [];

    for (let grp = 0; grp < 4; grp++) {
      const gEl = document.createElement('div');
      gEl.className = 'beat-group';
      for (let s = 0; s < 4; s++) {
        const stepIdx = grp * 4 + s;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `step-btn grp-${grp}`;
        btn.setAttribute('data-track', track.id);
        btn.setAttribute('data-step', String(stepIdx));
        btn.setAttribute('aria-label', `${track.name} step ${stepIdx + 1}`);
        btn.setAttribute('aria-pressed', 'false');
        btn.innerHTML =
          `<span class="step-led"></span>` +
          (track.type === 'synth' ? `<span class="step-note"></span>` : '') +
          `<span class="step-accent-pip" aria-hidden="true"></span>` +
          (track.type === 'synth' ? `<span class="step-slide-pip" aria-hidden="true"></span>` : '');

        btn.addEventListener('click', (e) => {
          safeUnlock();
          if (track.id === 'bass') {
            const cur = sequencer.getStep('bass', stepIdx);
            if (e.shiftKey && cur) {
              const next = Object.assign({}, cur, { accent: !cur.accent });
              sequencer.setStep('bass', stepIdx, next);
              renderStepButton('bass', stepIdx, next);
              return;
            }
            const nextVal = sequencer.toggleStep('bass', stepIdx);
            if (nextVal) {
              const pitched = Object.assign({}, nextVal, { note: bassNoteCursor });
              sequencer.setStep('bass', stepIdx, pitched);
              renderStepButton('bass', stepIdx, pitched);
              if (!sequencer.isPlaying()) {
                synth.triggerNote(pitched.note, engine.ensureContext().currentTime + 0.004, 0.16, 0.85, pitched.accent, false);
              }
            } else {
              renderStepButton('bass', stepIdx, null);
            }
          } else {
            const nextVal = sequencer.toggleStep(track.id, stepIdx, e.shiftKey ? true : false);
            renderStepButton(track.id, stepIdx, nextVal);
            if (nextVal > 0 && !sequencer.isPlaying()) {
              drums.trigger(track.id, engine.ensureContext().currentTime + 0.004, nextVal === 2 ? 1.1 : 0.85);
            }
          }
        });

        btn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          safeUnlock();
          if (track.id === 'bass') {
            openBassPopover(stepIdx, btn);
          } else {
            const nextVal = sequencer.toggleStep(track.id, stepIdx, 'cycle');
            renderStepButton(track.id, stepIdx, nextVal);
          }
        });

        gEl.appendChild(btn);
        stepBtnMatrix[track.id].push(btn);
      }
      stepRow.appendChild(gEl);
    }

    rowEl.appendChild(stepRow);
    seqGridEl.appendChild(rowEl);

    trackRowEls[track.id] = rowEl;
    muteBtnEls[track.id] = muteBtn;
    volSliderEls[track.id] = volSlider;
  });

  // Bass Step Note Popover
  const POPOVER_MIDI_RANGE = [
    36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47,
    48, 49, 50, 51, 52, 53, 55,
    28, 29, 31, 33, 34, 35,
  ];
  POPOVER_MIDI_RANGE.sort((a, b) => a - b);

  function renderPopoverContent() {
    if (editingBassStep < 0) return;
    const step = sequencer.getStep('bass', editingBassStep) || {
      note: bassNoteCursor,
      accent: false,
      slide: false,
      gate: 0.85,
    };
    popoverTitle.textContent = `BASS STEP ${String(editingBassStep + 1).padStart(2, '0')} · ${P.midiToNoteName(step.note)}`;
    popoverAccent.classList.toggle('is-active', !!step.accent);
    popoverSlide.classList.toggle('is-active', !!step.slide);
    popoverNotes.querySelectorAll('.note-pill').forEach((pill) => {
      pill.classList.toggle('is-active', Number(pill.getAttribute('data-midi')) === step.note);
    });
  }

  POPOVER_MIDI_RANGE.forEach((midi) => {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'note-pill';
    pill.setAttribute('data-midi', String(midi));
    pill.textContent = P.midiToNoteName(midi);
    pill.addEventListener('click', () => {
      if (editingBassStep < 0) return;
      safeUnlock();
      bassNoteCursor = midi;
      const cur = sequencer.getStep('bass', editingBassStep) || {
        note: midi,
        accent: false,
        slide: false,
        gate: 0.85,
      };
      const updated = Object.assign({}, cur, { note: midi });
      sequencer.setStep('bass', editingBassStep, updated);
      renderStepButton('bass', editingBassStep, updated);
      renderPopoverContent();
      synth.triggerNote(midi, engine.ensureContext().currentTime + 0.004, 0.18, updated.accent ? 1.0 : 0.86, updated.accent, false);
    });
    popoverNotes.appendChild(pill);
  });

  function openBassPopover(stepIdx, anchorEl) {
    editingBassStep = stepIdx;
    const existing = sequencer.getStep('bass', stepIdx);
    if (existing) {
      bassNoteCursor = existing.note;
    } else {
      const created = { note: bassNoteCursor, accent: false, slide: false, gate: 0.85 };
      sequencer.setStep('bass', stepIdx, created);
      renderStepButton('bass', stepIdx, created);
    }
    renderPopoverContent();
    bassPopover.hidden = false;
    const rect = anchorEl.getBoundingClientRect();
    const popW = 292;
    const popH = 198;
    const left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left - popW / 2 + rect.width / 2));
    const top = rect.top > popH + 16 ? rect.top - popH - 10 : Math.min(window.innerHeight - popH - 12, rect.bottom + 10);
    bassPopover.style.left = `${left}px`;
    bassPopover.style.top = `${top}px`;
  }

  function closeBassPopover() {
    editingBassStep = -1;
    bassPopover.hidden = true;
  }

  popoverClose.addEventListener('click', closeBassPopover);
  popoverAccent.addEventListener('click', () => {
    if (editingBassStep < 0) return;
    const cur = sequencer.getStep('bass', editingBassStep);
    if (!cur) return;
    const updated = Object.assign({}, cur, { accent: !cur.accent });
    sequencer.setStep('bass', editingBassStep, updated);
    renderStepButton('bass', editingBassStep, updated);
    renderPopoverContent();
  });
  popoverSlide.addEventListener('click', () => {
    if (editingBassStep < 0) return;
    const cur = sequencer.getStep('bass', editingBassStep);
    if (!cur) return;
    const updated = Object.assign({}, cur, { slide: !cur.slide, gate: !cur.slide ? 1.15 : 0.85 });
    sequencer.setStep('bass', editingBassStep, updated);
    renderStepButton('bass', editingBassStep, updated);
    renderPopoverContent();
  });
  popoverDel.addEventListener('click', () => {
    if (editingBassStep < 0) return;
    sequencer.setStep('bass', editingBassStep, null);
    renderStepButton('bass', editingBassStep, null);
    closeBassPopover();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!bassPopover.hidden && !bassPopover.contains(e.target) && !e.target.closest('.step-btn[data-track="bass"]')) {
      closeBassPopover();
    }
  });

  // Preset application
  function applyPreset(presetId) {
    const preset = P.clonePreset(presetId);
    activePresetId = preset.id;
    sequencer.loadPreset(preset);

    Object.keys(presetBtnEls).forEach((id) => {
      const isActive = id === preset.id;
      presetBtnEls[id].classList.toggle('is-active', isActive);
      presetBtnEls[id].setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });

    knobs.bpm.setValue(preset.bpm, true);
    knobs.swing.setValue(preset.swing, true);
    if (preset.synth) {
      updateWaveformButtons(preset.synth.waveform);
      synthKnobDefs.forEach((def) => {
        if (typeof preset.synth[def.key] === 'number') {
          knobs[def.key].setValue(preset.synth[def.key], true);
        }
      });
    }
    const firstBass = preset.steps.bass.find(Boolean);
    if (firstBass) bassNoteCursor = firstBass.note;

    refreshAllSteps();
    updateSynthReadout();
    updateOledLabels();
  }

  // Transport buttons
  playBtn.addEventListener('click', async () => {
    await safeUnlock();
    sequencer.toggle();
  });

  clearBtn.addEventListener('click', () => {
    safeUnlock();
    sequencer.clearAll();
    closeBassPopover();
    refreshAllSteps();
  });

  randomBtn.addEventListener('click', () => {
    safeUnlock();
    sequencer.randomize({ presetHint: activePresetId });
    const snap = sequencer.getStateSnapshot();
    const firstBass = snap.steps.bass.find(Boolean);
    if (firstBass) bassNoteCursor = firstBass.note;
    closeBassPopover();
    refreshAllSteps();
  });

  // OLED mode & theme chips
  document.querySelectorAll('[data-scope-mode]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const mode = chip.getAttribute('data-scope-mode');
      oledScope.setMode(mode);
      document.querySelectorAll('[data-scope-mode]').forEach((c) => {
        c.classList.toggle('is-active', c === chip);
      });
    });
  });

  document.querySelectorAll('[data-scope-theme]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const theme = chip.getAttribute('data-scope-theme');
      oledScope.setTheme(theme);
      oledScreenEl.classList.toggle('oled-green', theme === 'green');
      oledScreenEl.classList.toggle('oled-amber', theme === 'amber');
      document.querySelectorAll('[data-scope-theme]').forEach((c) => {
        c.classList.toggle('is-active', c === chip);
      });
    });
  });

  // Playable Polyphonic Keyboard
  function updateVoiceBadge() {
    const count = Math.max(keyboard.getActiveNotes().length, synth.getActiveNoteCount());
    voiceBadgeEl.classList.toggle('is-active', count > 0);
    voiceTextEl.textContent = `VOICES ${count}`;
  }

  const keyboard = TR808.createPianoKeyboard(keyboardMountEl, {
    baseMidi: 48,
    octaves: 2,
    minBaseMidi: 24,
    maxBaseMidi: 72,
    onBeforeInteract: () => safeUnlock(),
    onNoteOn: (midi, velocity) => {
      const ctx = engine.ensureContext();
      synth.noteOn(midi, velocity, ctx.currentTime);
      updateVoiceBadge();
    },
    onNoteOff: (midi) => {
      const ctx = engine.ensureContext();
      synth.noteOff(midi, ctx.currentTime);
      updateVoiceBadge();
    },
    onOctaveChange: () => {
      octReadoutEl.textContent = keyboard.getRangeLabel();
      updateVoiceBadge();
    },
  });
  octReadoutEl.textContent = keyboard.getRangeLabel();
  octDownBtn.addEventListener('click', () => keyboard.shiftOctave(-1));
  octUpBtn.addEventListener('click', () => keyboard.shiftOctave(1));

  // Global Spacebar Play/Stop & Escape popover close
  document.addEventListener('keydown', async (e) => {
    const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    if (e.key === 'Escape' && !bassPopover.hidden) {
      closeBassPopover();
      return;
    }
    if (e.code === 'Space' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && tag !== 'BUTTON') {
      e.preventDefault();
      if (e.repeat) return;
      await safeUnlock();
      sequencer.toggle();
    }
  });

  // Boot default killer groove and start OLED display loop
  applyPreset('hiphop');
  oledScope.start();

  // Expose workstation instance cleanly for debugging / inspection
  TR808.instance = {
    engine,
    drums,
    synth,
    sequencer,
    oledScope,
    keyboard,
    knobs,
    applyPreset,
    getActivePresetId: () => activePresetId,
  };
  return TR808.instance;
};

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => TR808.boot());
  } else {
    TR808.boot();
  }
}
