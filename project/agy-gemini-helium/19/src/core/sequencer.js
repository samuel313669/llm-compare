/**
 * Precision 16-Step Lookahead Sequencer
 * Anchors all audio scheduling strictly to AudioContext.currentTime using the
 * classic Chris Wilson lookahead scheduler pattern, paired with an independent
 * requestAnimationFrame queue for smooth, audio-synced visual playhead updates.
 *
 * Pure native JavaScript with zero external dependencies. Works identically
 * with live AudioContext instances and deterministic mock clocks in tests.
 */
TR808.createSequencer = function createSequencer(deps) {
  const opts = deps || {};
  const engine = opts.engine || null;
  const drums = opts.drums || null;
  const synth = opts.synth || null;
  const onStep = typeof opts.onStep === 'function' ? opts.onStep : null;
  const onPlayStateChange =
    typeof opts.onPlayStateChange === 'function' ? opts.onPlayStateChange : null;
  const onScheduleEvent =
    typeof opts.onScheduleEvent === 'function' ? opts.onScheduleEvent : null;

  const STEPS = 16;
  const DRUM_TRACK_IDS = ['bd', 'sd', 'cp', 'ch', 'oh', 'cb'];
  const TRACK_IDS = ['bd', 'sd', 'cp', 'ch', 'oh', 'cb', 'bass'];
  const TRACK_SET = new Set(TRACK_IDS);

  const DEFAULT_LOOKAHEAD_MS = 25;
  const DEFAULT_SCHEDULE_AHEAD_SEC = 0.11;
  const START_LEAD_SEC = 0.025;
  const VISUAL_LEAD_SEC = 0.012;
  const MIN_BPM = 60;
  const MAX_BPM = 180;
  const MIN_SWING = 0;
  const MAX_SWING = 75;
  const DRUM_VEL_NORMAL = 0.85;
  const DRUM_VEL_ACCENT = 1.12;
  const BASS_VEL_NORMAL = 0.86;
  const BASS_VEL_ACCENT = 1.0;
  const DEFAULT_BASS_NOTE = 36;
  const DEFAULT_BASS_GATE = 0.85;
  const MIN_BASS_DURATION_SEC = 0.04;

  const DEFAULT_VOLUMES = {
    bd: 1.0,
    sd: 0.85,
    cp: 0.78,
    ch: 0.56,
    oh: 0.52,
    cb: 0.48,
    bass: 0.92,
  };

  const lookaheadMs =
    typeof opts.lookaheadMs === 'number' && Number.isFinite(opts.lookaheadMs) && opts.lookaheadMs > 0
      ? opts.lookaheadMs
      : DEFAULT_LOOKAHEAD_MS;
  const scheduleAheadSec =
    typeof opts.scheduleAheadSec === 'number' &&
    Number.isFinite(opts.scheduleAheadSec) &&
    opts.scheduleAheadSec > 0
      ? opts.scheduleAheadSec
      : DEFAULT_SCHEDULE_AHEAD_SEC;

  function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function isValidTrack(trackId) {
    return typeof trackId === 'string' && TRACK_SET.has(trackId);
  }

  function normalizeStepIndex(stepIndex) {
    const n = Number(stepIndex);
    if (!Number.isFinite(n)) return -1;
    const idx = Math.floor(n);
    return idx >= 0 && idx < STEPS ? idx : -1;
  }

  function normalizeDrumStep(value) {
    if (value === 2 || value === '2') return 2;
    if (value === 1 || value === '1' || value === true) return 1;
    return 0;
  }

  function normalizeGate(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return DEFAULT_BASS_GATE;
    return Math.max(0.05, Math.min(2.0, n));
  }

  function normalizeBassStep(value) {
    if (!value || typeof value !== 'object') return null;
    const noteNum = Number(value.note);
    if (!Number.isFinite(noteNum)) return null;
    return {
      note: Math.max(12, Math.min(108, Math.round(noteNum))),
      accent: Boolean(value.accent),
      slide: Boolean(value.slide),
      gate: normalizeGate(value.gate),
    };
  }

  function cloneStep(trackId, value) {
    if (trackId === 'bass') {
      return value
        ? {
            note: value.note,
            accent: value.accent,
            slide: value.slide,
            gate: value.gate,
          }
        : null;
    }
    return value;
  }

  function createEmptySteps() {
    const map = {};
    for (let i = 0; i < TRACK_IDS.length; i++) {
      const id = TRACK_IDS[i];
      map[id] = new Array(STEPS).fill(id === 'bass' ? null : 0);
    }
    return map;
  }

  function createDefaultMutes() {
    const map = {};
    for (let i = 0; i < TRACK_IDS.length; i++) {
      map[TRACK_IDS[i]] = false;
    }
    return map;
  }

  function readInitialVolumes() {
    const map = {};
    for (let i = 0; i < DRUM_TRACK_IDS.length; i++) {
      const id = DRUM_TRACK_IDS[i];
      const v = drums && typeof drums.getTrackVolume === 'function' ? drums.getTrackVolume(id) : NaN;
      map[id] = Number.isFinite(v) ? clampNumber(v, 0, 1.25, DEFAULT_VOLUMES[id]) : DEFAULT_VOLUMES[id];
    }
    const bv = synth && typeof synth.getBassVolume === 'function' ? synth.getBassVolume() : NaN;
    map.bass = Number.isFinite(bv) ? clampNumber(bv, 0, 1.2, DEFAULT_VOLUMES.bass) : DEFAULT_VOLUMES.bass;
    return map;
  }

  let bpm = 120;
  let swing = 0;
  let volumes = readInitialVolumes();
  let mutes = createDefaultMutes();
  let steps = createEmptySteps();
  let lastBassNote = DEFAULT_BASS_NOTE;

  let playing = false;
  let disposed = false;
  let currentStep = 0;
  let currentDisplayStep = -1;
  let nextNoteTime = 0;
  let timerId = null;
  let rafId = null;
  const visualQueue = [];

  /**
   * Computes exact 16th-note duration for a given step index and swing percentage.
   * For every even/odd step pair:
   *   baseStep * (1 + r) + baseStep * (1 - r) === 2 * baseStep
   * ensuring zero cumulative tempo drift across arbitrarily many bars.
   */
  function computeStepInterval(stepIndex, bpmVal, swingVal) {
    const effectiveBpm =
      bpmVal !== undefined ? clampNumber(bpmVal, MIN_BPM, MAX_BPM, bpm) : bpm;
    const effectiveSwing =
      swingVal !== undefined ? clampNumber(swingVal, MIN_SWING, MAX_SWING, swing) : swing;
    const baseStep = 60 / effectiveBpm / 4;
    const r = (effectiveSwing / 100) * 0.5;
    const rawIdx = Math.floor(Number(stepIndex) || 0);
    const idx = ((rawIdx % STEPS) + STEPS) % STEPS;
    return idx % 2 === 0 ? baseStep * (1 + r) : baseStep * (1 - r);
  }

  function emitPlayStateChange(isNowPlaying) {
    if (onPlayStateChange) {
      onPlayStateChange(isNowPlaying);
    }
  }

  function emitScheduleEvent(event) {
    if (onScheduleEvent) {
      onScheduleEvent(event);
    }
  }

  function cancelVisualFrame() {
    if (rafId !== null) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      rafId = null;
    }
  }

  function getClockTime() {
    if (!engine) return 0;
    if (typeof engine.getContext === 'function') {
      const ctx = engine.getContext();
      if (ctx && typeof ctx.currentTime === 'number') {
        return ctx.currentTime;
      }
    }
    if (typeof engine.getCurrentTime === 'function') {
      return engine.getCurrentTime();
    }
    return 0;
  }

  function visualTick() {
    rafId = null;
    if (!playing || disposed) return;

    const threshold = getClockTime() + VISUAL_LEAD_SEC;
    let latest = null;
    while (visualQueue.length > 0 && visualQueue[0].time <= threshold) {
      latest = visualQueue.shift();
    }

    if (latest !== null) {
      currentDisplayStep = latest.stepIndex;
      if (onStep) {
        onStep(latest.stepIndex, latest.time);
      }
    }

    if (playing && !disposed) {
      scheduleVisualFrame();
    }
  }

  function scheduleVisualFrame() {
    if (!playing || disposed || rafId !== null) return;
    if (typeof requestAnimationFrame !== 'function') return;
    rafId = requestAnimationFrame(visualTick);
  }

  function scheduleStep(stepIndex, stepTime, stepInterval) {
    visualQueue.push({ stepIndex, time: stepTime });

    emitScheduleEvent({
      type: 'step',
      trackId: null,
      stepIndex,
      time: stepTime,
      velocity: null,
      note: null,
      accent: false,
      slide: false,
      duration: stepInterval,
    });

    // Normal track order (bd, sd, cp, ch, oh, cb) ensures a ch on a later step
    // chokes an earlier oh (authentic TR-808 behavior) without choking a same-step oh.
    for (let i = 0; i < DRUM_TRACK_IDS.length; i++) {
      const trackId = DRUM_TRACK_IDS[i];
      if (mutes[trackId]) continue;

      const val = steps[trackId][stepIndex];
      if (val !== 1 && val !== 2) continue;

      const isAccent = val === 2;
      const velocity = isAccent ? DRUM_VEL_ACCENT : DRUM_VEL_NORMAL;

      if (drums && typeof drums.trigger === 'function') {
        drums.trigger(trackId, stepTime, velocity);
      }

      emitScheduleEvent({
        type: 'drum',
        trackId,
        stepIndex,
        time: stepTime,
        velocity,
        note: null,
        accent: isAccent,
        slide: false,
        duration: null,
      });
    }

    if (!mutes.bass) {
      const bassStep = steps.bass[stepIndex];
      if (bassStep && typeof bassStep === 'object') {
        const note = bassStep.note;
        const accent = Boolean(bassStep.accent);
        const slide = Boolean(bassStep.slide);
        const gate = normalizeGate(bassStep.gate);
        const duration = Math.max(MIN_BASS_DURATION_SEC, stepInterval * gate);
        const velocity = accent ? BASS_VEL_ACCENT : BASS_VEL_NORMAL;

        if (synth && typeof synth.triggerNote === 'function') {
          synth.triggerNote(note, stepTime, duration, velocity, accent, slide);
        }

        emitScheduleEvent({
          type: 'bass',
          trackId: 'bass',
          stepIndex,
          time: stepTime,
          velocity,
          note,
          accent,
          slide,
          duration,
        });
      }
    }
  }

  function tickScheduler() {
    if (!playing || disposed) return 0;
    if (!engine || typeof engine.ensureContext !== 'function') return 0;

    const ctx = engine.ensureContext();
    const currentTime = ctx && typeof ctx.currentTime === 'number' ? ctx.currentTime : 0;
    const horizon = currentTime + scheduleAheadSec;
    let scheduled = 0;

    while (playing && !disposed && nextNoteTime < horizon) {
      const stepIdx = currentStep;
      const stepTime = nextNoteTime;
      const stepInterval = computeStepInterval(stepIdx, bpm, swing);

      scheduleStep(stepIdx, stepTime, stepInterval);

      nextNoteTime += stepInterval;
      currentStep = (currentStep + 1) % STEPS;
      scheduled += 1;
    }

    return scheduled;
  }

  function start() {
    if (disposed || playing) return false;
    if (!engine || typeof engine.ensureContext !== 'function') {
      throw new Error('Sequencer requires an engine with ensureContext().');
    }

    const ctx = engine.ensureContext();
    const currentTime = ctx && typeof ctx.currentTime === 'number' ? ctx.currentTime : 0;

    playing = true;
    currentStep = 0;
    currentDisplayStep = -1;
    visualQueue.length = 0;
    nextNoteTime = currentTime + START_LEAD_SEC;

    emitPlayStateChange(true);

    if (!playing || disposed) return false;

    tickScheduler();

    if (playing && !disposed) {
      if (timerId === null && typeof setInterval === 'function') {
        timerId = setInterval(tickScheduler, lookaheadMs);
      }
      scheduleVisualFrame();
    }

    return playing;
  }

  function stop() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
    cancelVisualFrame();
    visualQueue.length = 0;

    const wasPlaying = playing;
    playing = false;
    currentStep = 0;
    currentDisplayStep = -1;

    if (wasPlaying) {
      emitPlayStateChange(false);
    }
  }

  function toggle() {
    if (playing) {
      stop();
      return false;
    }
    return start();
  }

  function setBpm(val) {
    bpm = clampNumber(val, MIN_BPM, MAX_BPM, bpm);
    return bpm;
  }

  function getBpm() {
    return bpm;
  }

  function setSwing(val) {
    swing = clampNumber(val, MIN_SWING, MAX_SWING, swing);
    return swing;
  }

  function getSwing() {
    return swing;
  }

  function setStep(trackId, stepIndex, value) {
    if (!isValidTrack(trackId)) return null;
    const idx = normalizeStepIndex(stepIndex);
    if (idx === -1) return null;

    if (trackId === 'bass') {
      const normalized = normalizeBassStep(value);
      steps.bass[idx] = normalized;
      if (normalized) {
        lastBassNote = normalized.note;
      }
      return cloneStep('bass', normalized);
    }

    const normalizedDrum = normalizeDrumStep(value);
    steps[trackId][idx] = normalizedDrum;
    return normalizedDrum;
  }

  function getStep(trackId, stepIndex) {
    if (!isValidTrack(trackId)) return null;
    const idx = normalizeStepIndex(stepIndex);
    if (idx === -1) return null;
    return cloneStep(trackId, steps[trackId][idx]);
  }

  function toggleStep(trackId, stepIndex, accentMode) {
    if (!isValidTrack(trackId)) return null;
    const idx = normalizeStepIndex(stepIndex);
    if (idx === -1) return null;

    if (trackId === 'bass') {
      const current = steps.bass[idx];
      if (current === null) {
        return setStep('bass', idx, {
          note: lastBassNote || DEFAULT_BASS_NOTE,
          accent: false,
          slide: false,
          gate: DEFAULT_BASS_GATE,
        });
      }
      return setStep('bass', idx, null);
    }

    const currentDrum = steps[trackId][idx];
    if (accentMode === 'cycle') {
      return setStep(trackId, idx, (currentDrum + 1) % 3);
    }
    if (accentMode) {
      return setStep(trackId, idx, currentDrum === 2 ? 0 : 2);
    }
    return setStep(trackId, idx, currentDrum === 0 ? 1 : 0);
  }

  function setTrackMute(trackId, muted) {
    if (!isValidTrack(trackId)) return false;
    const flag = Boolean(muted);
    mutes[trackId] = flag;
    if (trackId === 'bass' && synth && typeof synth.setBassMuted === 'function') {
      synth.setBassMuted(flag);
    }
    return flag;
  }

  function isTrackMuted(trackId) {
    if (!isValidTrack(trackId)) return false;
    return Boolean(mutes[trackId]);
  }

  function toggleTrackMute(trackId) {
    if (!isValidTrack(trackId)) return false;
    return setTrackMute(trackId, !mutes[trackId]);
  }

  function setTrackVolume(trackId, vol) {
    if (!isValidTrack(trackId)) return 0;
    const maxVol = trackId === 'bass' ? 1.2 : 1.25;
    const clamped = clampNumber(vol, 0, maxVol, volumes[trackId]);
    volumes[trackId] = clamped;

    if (trackId === 'bass') {
      if (synth && typeof synth.setBassVolume === 'function') {
        synth.setBassVolume(clamped);
      }
    } else if (drums && typeof drums.setTrackVolume === 'function') {
      drums.setTrackVolume(trackId, clamped);
    }

    return clamped;
  }

  function getTrackVolume(trackId) {
    if (!isValidTrack(trackId)) return 0;
    return volumes[trackId];
  }

  function applySteps(rawSteps) {
    const nextSteps = createEmptySteps();
    for (let i = 0; i < TRACK_IDS.length; i++) {
      const id = TRACK_IDS[i];
      const src = Array.isArray(rawSteps[id]) ? rawSteps[id] : null;
      if (!src) continue;
      const limit = Math.min(STEPS, src.length);
      for (let s = 0; s < limit; s++) {
        if (id === 'bass') {
          const normalized = normalizeBassStep(src[s]);
          nextSteps.bass[s] = normalized;
          if (normalized) {
            lastBassNote = normalized.note;
          }
        } else {
          nextSteps[id][s] = normalizeDrumStep(src[s]);
        }
      }
    }
    steps = nextSteps;
  }

  function loadPreset(presetData) {
    if (!presetData || typeof presetData !== 'object') {
      return getStateSnapshot();
    }

    if (presetData.bpm !== undefined) {
      setBpm(presetData.bpm);
    }
    if (presetData.swing !== undefined) {
      setSwing(presetData.swing);
    }

    const synthParams =
      presetData.synthParams && typeof presetData.synthParams === 'object'
        ? presetData.synthParams
        : presetData.synth && typeof presetData.synth === 'object'
          ? presetData.synth
          : null;
    if (synthParams && synth && typeof synth.setParams === 'function') {
      synth.setParams(Object.assign({}, synthParams));
    }

    if (presetData.steps && typeof presetData.steps === 'object') {
      applySteps(presetData.steps);
    }

    if (presetData.volumes && typeof presetData.volumes === 'object') {
      for (let i = 0; i < TRACK_IDS.length; i++) {
        const id = TRACK_IDS[i];
        if (presetData.volumes[id] !== undefined) {
          setTrackVolume(id, presetData.volumes[id]);
        }
      }
    }

    if (presetData.mutes && typeof presetData.mutes === 'object') {
      for (let i = 0; i < TRACK_IDS.length; i++) {
        const id = TRACK_IDS[i];
        setTrackMute(id, Boolean(presetData.mutes[id]));
      }
    } else if (presetData.steps && typeof presetData.steps === 'object') {
      for (let i = 0; i < TRACK_IDS.length; i++) {
        setTrackMute(TRACK_IDS[i], false);
      }
    }

    return getStateSnapshot();
  }

  function clearTrack(trackId) {
    if (!isValidTrack(trackId)) return;
    steps[trackId] = new Array(STEPS).fill(trackId === 'bass' ? null : 0);
  }

  function clearAll() {
    for (let i = 0; i < TRACK_IDS.length; i++) {
      clearTrack(TRACK_IDS[i]);
    }
  }

  function generateFallbackPattern(options) {
    const cfg = options && typeof options === 'object' ? options : {};
    const density = clampNumber(cfg.density, 0.15, 1.0, 0.6);
    const out = createEmptySteps();
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const roll = (prob) => Math.random() < prob;

    // Kick: strong anchor on beat 1 plus groove-friendly syncopation
    const kickArchetypes = [
      [0, 4, 8, 12],
      [0, 3, 6, 10, 12],
      [0, 7, 10, 14],
      [0, 4, 8, 11, 14],
    ];
    const kickBase = pick(kickArchetypes);
    for (let i = 0; i < kickBase.length; i++) {
      const s = kickBase[i];
      out.bd[s] = s === 0 || s === 8 ? 2 : 1;
    }
    if (roll(0.45 * density)) out.bd[pick([2, 6, 9, 13, 15])] = 1;

    // Snare & clap backbeat on 4 and 12 with subtle ghosts
    out.sd[4] = roll(0.65) ? 2 : 1;
    out.sd[12] = roll(0.65) ? 2 : 1;
    if (roll(0.55 * density)) out.sd[pick([7, 9, 11, 15])] = 1;

    if (roll(0.75)) {
      out.cp[4] = 1;
      out.cp[12] = 2;
      if (roll(0.35 * density)) out.cp[pick([14, 15])] = 1;
    } else {
      out.cp[pick([4, 12])] = 2;
      if (roll(0.5)) out.cp[pick([6, 10, 14])] = 1;
    }

    // Closed / open hi-hats
    const sixteenths = roll(0.45 * density);
    for (let s = 0; s < STEPS; s++) {
      if (sixteenths) {
        if (roll(0.62 + 0.28 * density)) {
          out.ch[s] = s % 4 === 2 ? 2 : 1;
        }
      } else if (s % 2 === 0 && roll(0.82)) {
        out.ch[s] = s % 4 === 2 ? 2 : 1;
      } else if (s % 2 === 1 && roll(0.32 * density)) {
        out.ch[s] = 1;
      }
    }
    const offbeats = [2, 6, 10, 14];
    for (let i = 0; i < offbeats.length; i++) {
      const s = offbeats[i];
      if (roll(0.42 * density)) {
        out.oh[s] = roll(0.35) ? 2 : 1;
        out.ch[s] = 0;
      }
    }

    // Cowbell accents
    for (let s = 0; s < STEPS; s++) {
      if (s % 2 === 1 && roll(0.14 * density)) {
        out.cb[s] = roll(0.3) ? 2 : 1;
      } else if (s % 4 === 2 && roll(0.18 * density)) {
        out.cb[s] = 1;
      }
    }

    // Acid bass in minor pentatonic
    const roots = [29, 31, 33, 36, 38];
    const root = Number.isFinite(Number(cfg.rootNote)) ? Math.round(Number(cfg.rootNote)) : pick(roots);
    const scale = [0, 3, 5, 7, 10, 12];
    let hasPrev = false;
    for (let s = 0; s < STEPS; s++) {
      const prob = s === 0 ? 0.9 : s % 4 === 0 ? 0.52 * density + 0.15 : 0.36 * density + 0.12;
      if (!roll(prob)) {
        hasPrev = false;
        continue;
      }
      const interval = s === 0 ? 0 : pick(scale);
      const accent = s === 0 ? roll(0.4) : roll(0.28);
      const slide = hasPrev && roll(0.24);
      out.bass[s] = {
        note: Math.max(12, Math.min(108, root + interval)),
        accent,
        slide,
        gate: DEFAULT_BASS_GATE,
      };
      hasPrev = true;
    }

    return out;
  }

  function randomize(options) {
    const presetsApi =
      typeof TR808 !== 'undefined' && TR808 && TR808.Presets ? TR808.Presets : null;

    if (presetsApi && typeof presetsApi.generateRandomPattern === 'function') {
      const generated = presetsApi.generateRandomPattern(options);
      if (generated && typeof generated === 'object') {
        if (generated.bpm !== undefined) setBpm(generated.bpm);
        if (generated.swing !== undefined) setSwing(generated.swing);

        const synthParams =
          generated.synthParams && typeof generated.synthParams === 'object'
            ? generated.synthParams
            : generated.synth && typeof generated.synth === 'object'
              ? generated.synth
              : null;
        if (synthParams && synth && typeof synth.setParams === 'function') {
          synth.setParams(Object.assign({}, synthParams));
        }

        if (generated.steps && typeof generated.steps === 'object') {
          applySteps(generated.steps);
        } else if (TRACK_IDS.some((id) => Array.isArray(generated[id]))) {
          applySteps(generated);
        } else {
          applySteps(generateFallbackPattern(options));
        }

        if (generated.volumes && typeof generated.volumes === 'object') {
          for (let i = 0; i < TRACK_IDS.length; i++) {
            const id = TRACK_IDS[i];
            if (generated.volumes[id] !== undefined) {
              setTrackVolume(id, generated.volumes[id]);
            }
          }
        }

        if (generated.mutes && typeof generated.mutes === 'object') {
          for (let i = 0; i < TRACK_IDS.length; i++) {
            const id = TRACK_IDS[i];
            if (generated.mutes[id] !== undefined) {
              setTrackMute(id, Boolean(generated.mutes[id]));
            }
          }
        }

        return getStateSnapshot();
      }
    }

    applySteps(generateFallbackPattern(options));
    return getStateSnapshot();
  }

  function getStateSnapshot() {
    const clonedSteps = {};
    for (let i = 0; i < TRACK_IDS.length; i++) {
      const id = TRACK_IDS[i];
      clonedSteps[id] = new Array(STEPS);
      for (let s = 0; s < STEPS; s++) {
        clonedSteps[id][s] = cloneStep(id, steps[id][s]);
      }
    }

    return {
      bpm,
      swing,
      volumes: Object.assign({}, volumes),
      mutes: Object.assign({}, mutes),
      steps: clonedSteps,
    };
  }

  function getCurrentStep() {
    return currentDisplayStep;
  }

  function dispose() {
    disposed = true;
    stop();
    visualQueue.length = 0;
  }

  if (opts.initialPreset) {
    loadPreset(opts.initialPreset);
  }

  return {
    start,
    stop,
    toggle,
    isPlaying: () => playing,
    setBpm,
    getBpm,
    setSwing,
    getSwing,
    setStep,
    getStep,
    toggleStep,
    setTrackMute,
    isTrackMuted,
    toggleTrackMute,
    setTrackVolume,
    getTrackVolume,
    loadPreset,
    clearAll,
    clearTrack,
    randomize,
    getStateSnapshot,
    getCurrentStep,
    computeStepInterval,
    tickScheduler,
    dispose,
  };
};
