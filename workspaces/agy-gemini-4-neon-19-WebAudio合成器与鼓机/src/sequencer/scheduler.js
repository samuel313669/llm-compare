/**
 * TR-808 Workstation — Module 2B: Drift-Free Lookahead Sequencer & Scheduler
 * Pure Vanilla JS (zero external dependencies, zero ES module syntax, single-file safe)
 *
 * Exports on window.TR808:
 *   - TR808.Sequencer
 */
(function (TR808) {
  'use strict';

  var NUM_STEPS = 16;
  var MIN_BPM = 60;
  var MAX_BPM = 180;
  var DEFAULT_BPM = 92;
  var MIN_SWING = 0;
  var MAX_SWING = 70;
  var DEFAULT_SWING = 18;
  var MIN_BASS_MIDI = 24;
  var MAX_BASS_MIDI = 72;
  var DEFAULT_BASS_MIDI = 36; // C2
  var MIN_VOLUME = 0;
  var MAX_VOLUME = 1.2;
  var DEFAULT_VOLUME = 0.85;
  var START_OFFSET_SEC = 0.04;
  var VISUAL_LEAD_SEC = 0.005;
  var MAX_VISUAL_QUEUE = 512;

  var DEFAULT_TRACKS = [
    { id: 'kick',      name: 'BD / Kick',      short: 'BD', type: 'drum',  defaultVolume: 0.95, color: '#e53935' },
    { id: 'snare',     name: 'SD / Snare',     short: 'SD', type: 'drum',  defaultVolume: 0.85, color: '#fb8c00' },
    { id: 'closedHat', name: 'CH / Closed HH', short: 'CH', type: 'drum',  defaultVolume: 0.72, color: '#fdd835' },
    { id: 'openHat',   name: 'OH / Open HH',   short: 'OH', type: 'drum',  defaultVolume: 0.70, color: '#ffee58' },
    { id: 'clap',      name: 'CP / Hand Clap', short: 'CP', type: 'drum',  defaultVolume: 0.82, color: '#ff7043' },
    { id: 'cowbell',   name: 'CB / Cowbell',   short: 'CB', type: 'drum',  defaultVolume: 0.65, color: '#ab47bc' },
    { id: 'bass',      name: 'BASS / Acid',    short: 'BS', type: 'synth', defaultVolume: 0.80, color: '#26c6da' }
  ];

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function normalizeStepValue(value) {
    if (typeof value === 'boolean') {
      return value ? 1 : 0;
    }
    var num = Number(value);
    if (!Number.isFinite(num) || num <= 0) {
      return 0;
    }
    return Math.round(clamp(num, 0, 2));
  }

  function parseMidiNote(note, fallback) {
    var fb = typeof fallback === 'number' && Number.isFinite(fallback) ? fallback : DEFAULT_BASS_MIDI;
    if (typeof note === 'number') {
      if (!Number.isFinite(note)) return fb;
      return Math.round(clamp(note, MIN_BASS_MIDI, MAX_BASS_MIDI));
    }
    if (typeof note === 'string') {
      var trimmed = note.trim();
      if (trimmed !== '' && !isNaN(Number(trimmed))) {
        return Math.round(clamp(Number(trimmed), MIN_BASS_MIDI, MAX_BASS_MIDI));
      }
      if (typeof TR808.noteNameToMidi === 'function') {
        var parsed = TR808.noteNameToMidi(trimmed);
        if (parsed !== null && Number.isFinite(parsed)) {
          return Math.round(clamp(parsed, MIN_BASS_MIDI, MAX_BASS_MIDI));
        }
      }
    }
    return fb;
  }

  function createZeroArray(length) {
    var arr = new Array(length);
    for (var i = 0; i < length; i++) {
      arr[i] = 0;
    }
    return arr;
  }

  function createFallbackEmptyPattern(tracks, numSteps) {
    var steps = {};
    for (var i = 0; i < tracks.length; i++) {
      steps[tracks[i].id] = createZeroArray(numSteps);
    }
    var bassNotes = new Array(numSteps);
    for (var s = 0; s < numSteps; s++) {
      bassNotes[s] = DEFAULT_BASS_MIDI;
    }
    return {
      steps: steps,
      bassNotes: bassNotes
    };
  }

  function createFallbackRandomPattern(tracks, numSteps) {
    var pattern = createFallbackEmptyPattern(tracks, numSteps);
    var scale = [36, 39, 41, 43, 46, 48]; // C minor pentatonic
    for (var s = 0; s < numSteps; s++) {
      if (pattern.steps.kick) {
        if (s === 0) pattern.steps.kick[s] = 2;
        else if (s === 8 && Math.random() < 0.75) pattern.steps.kick[s] = 1;
        else if ((s === 3 || s === 6 || s === 10 || s === 14) && Math.random() < 0.35) pattern.steps.kick[s] = 1;
      }
      if (pattern.steps.snare) {
        if (s === 4 || s === 12) pattern.steps.snare[s] = 2;
        else if (s % 2 === 1 && Math.random() < 0.12) pattern.steps.snare[s] = 1;
      }
      if (pattern.steps.closedHat) {
        if (s % 2 === 0 && Math.random() < 0.85) pattern.steps.closedHat[s] = s % 4 === 0 ? 2 : 1;
        else if (Math.random() < 0.45) pattern.steps.closedHat[s] = 1;
      }
      if (pattern.steps.openHat) {
        if ((s === 2 || s === 6 || s === 10 || s === 14) && Math.random() < 0.3) {
          pattern.steps.openHat[s] = 1;
          if (pattern.steps.closedHat) pattern.steps.closedHat[s] = 0;
        }
      }
      if (pattern.steps.clap) {
        if ((s === 4 || s === 12) && Math.random() < 0.75) pattern.steps.clap[s] = 1;
      }
      if (pattern.steps.cowbell) {
        if (s % 2 === 1 && Math.random() < 0.15) pattern.steps.cowbell[s] = 1;
      }
      if (pattern.steps.bass) {
        if (s === 0 || Math.random() < 0.42) {
          pattern.steps.bass[s] = Math.random() < 0.25 ? 2 : 1;
        }
      }
      pattern.bassNotes[s] = scale[Math.floor(Math.random() * scale.length)];
    }
    return pattern;
  }

  /**
   * 16-Step Drift-Free Lookahead Sequencer (Chris Wilson scheduling pattern).
   * Supports independent UI editing before Web Audio AudioContext unlock.
   */
  class Sequencer {
    constructor(options) {
      var opts = options || {};

      this.audioCtx = opts.audioCtx || null;
      this.drumEngine = opts.drumEngine || null;
      this.synthEngine = opts.synthEngine || null;

      this.onStepSchedule = typeof opts.onStepSchedule === 'function' ? opts.onStepSchedule : null;
      this.onStepVisual = typeof opts.onStepVisual === 'function' ? opts.onStepVisual : null;
      this.onStateChange = typeof opts.onStateChange === 'function' ? opts.onStateChange : null;

      // Timing constants
      this.numSteps = NUM_STEPS;
      this.lookaheadMs = 25;
      this.scheduleAheadTime = 0.1;

      // Core transport & groove state
      var initBpm = opts.bpm !== undefined && Number.isFinite(Number(opts.bpm))
        ? Math.round(clamp(Number(opts.bpm), MIN_BPM, MAX_BPM))
        : DEFAULT_BPM;
      var initSwing = opts.swing !== undefined && Number.isFinite(Number(opts.swing))
        ? Math.round(clamp(Number(opts.swing), MIN_SWING, MAX_SWING))
        : DEFAULT_SWING;

      this.bpm = initBpm;
      this.swing = initSwing;
      this.isPlaying = false;
      this.currentStep = -1;
      this.activePresetId = null;

      // Track catalog
      if (Array.isArray(TR808.TRACKS) && TR808.TRACKS.length > 0) {
        this.tracks = TR808.TRACKS.slice();
      } else {
        this.tracks = DEFAULT_TRACKS.map(function (t) {
          return Object.assign({}, t);
        });
      }

      // Pattern matrix and bass note lane
      var initialPattern = typeof TR808.createEmptyPattern === 'function'
        ? TR808.createEmptyPattern()
        : createFallbackEmptyPattern(this.tracks, this.numSteps);
      this.pattern = this._normalizePattern(initialPattern);

      // Per-track mixer state
      this.trackState = {};
      for (var i = 0; i < this.tracks.length; i++) {
        var tr = this.tracks[i];
        var defVol = typeof tr.defaultVolume === 'number' && Number.isFinite(tr.defaultVolume)
          ? clamp(tr.defaultVolume, MIN_VOLUME, MAX_VOLUME)
          : DEFAULT_VOLUME;
        this.trackState[tr.id] = {
          volume: defVol,
          muted: false,
          solo: false
        };
      }

      // Internal lookahead scheduler state
      this._timerId = null;
      this._nextStepIndex = 0;
      this._nextStepGridTime = 0;
      this._visualQueue = [];
      this._lastVisualStep = -1;
      this._pendingSynthPatch = null;
    }

    /**
     * Deep-copy and normalize any pattern object into guaranteed 16-step arrays.
     */
    _normalizePattern(rawPattern) {
      var src = rawPattern && typeof rawPattern === 'object' ? rawPattern : {};
      var srcSteps = src.steps && typeof src.steps === 'object' ? src.steps : {};
      var srcBass = Array.isArray(src.bassNotes) ? src.bassNotes : [];

      var steps = {};
      for (var i = 0; i < this.tracks.length; i++) {
        var trackId = this.tracks[i].id;
        var rowSrc = Array.isArray(srcSteps[trackId]) ? srcSteps[trackId] : null;
        var row = new Array(this.numSteps);
        for (var s = 0; s < this.numSteps; s++) {
          row[s] = rowSrc && s < rowSrc.length ? normalizeStepValue(rowSrc[s]) : 0;
        }
        steps[trackId] = row;
      }

      var bassNotes = new Array(this.numSteps);
      for (var b = 0; b < this.numSteps; b++) {
        bassNotes[b] = b < srcBass.length
          ? parseMidiNote(srcBass[b], DEFAULT_BASS_MIDI)
          : DEFAULT_BASS_MIDI;
      }

      return {
        steps: steps,
        bassNotes: bassNotes
      };
    }

    /**
     * Attach or replace Web Audio context and synthesis engines after construction.
     */
    attachAudio(audioCtx, drumEngine, synthEngine) {
      if (
        arguments.length === 1 &&
        audioCtx &&
        typeof audioCtx === 'object' &&
        ('audioCtx' in audioCtx || 'drumEngine' in audioCtx || 'synthEngine' in audioCtx)
      ) {
        var opts = audioCtx;
        if (opts.audioCtx !== undefined) this.audioCtx = opts.audioCtx;
        if (opts.drumEngine !== undefined) this.drumEngine = opts.drumEngine;
        if (opts.synthEngine !== undefined) this.synthEngine = opts.synthEngine;
      } else {
        if (audioCtx !== undefined) this.audioCtx = audioCtx;
        if (drumEngine !== undefined) this.drumEngine = drumEngine;
        if (synthEngine !== undefined) this.synthEngine = synthEngine;
      }

      if (
        this.synthEngine &&
        this._pendingSynthPatch &&
        typeof this.synthEngine.setPatch === 'function'
      ) {
        this.synthEngine.setPatch(this._pendingSynthPatch);
        this._pendingSynthPatch = null;
      }
    }

    // -------------------------------------------------------------------------
    // Timing Math (Pure & Drift-Free)
    // -------------------------------------------------------------------------

    /**
     * Straight 16th-note step duration in seconds.
     */
    getStepDuration(bpm) {
      var effectiveBpm = (typeof bpm === 'number' && Number.isFinite(bpm) && bpm > 0)
        ? bpm
        : this.bpm;
      return 60.0 / effectiveBpm / 4.0;
    }

    /**
     * Additive swing offset in seconds for a given step index.
     * Even steps always return 0; odd steps shift later without moving the grid.
     */
    getSwingOffset(stepIndex, bpm, swing) {
      if (((stepIndex % 2) + 2) % 2 === 0) {
        return 0;
      }
      var stepDur = this.getStepDuration(bpm);
      var swingVal = (swing !== undefined && swing !== null && Number.isFinite(Number(swing)))
        ? Number(swing)
        : this.swing;
      return (swingVal / 100) * (stepDur * 0.66);
    }

    // -------------------------------------------------------------------------
    // Lookahead Scheduling Loop
    // -------------------------------------------------------------------------

    start() {
      if (!this.audioCtx) {
        return false;
      }
      if (this.isPlaying) {
        return true;
      }

      if (this._timerId !== null) {
        clearInterval(this._timerId);
        this._timerId = null;
      }

      this._nextStepIndex = 0;
      this._nextStepGridTime = this.audioCtx.currentTime + START_OFFSET_SEC;
      this._visualQueue = [];
      this._lastVisualStep = -1;
      this.currentStep = -1;
      this.isPlaying = true;

      var self = this;
      this._schedulerTick();
      this._timerId = setInterval(function () {
        self._schedulerTick();
      }, this.lookaheadMs);

      this._emitStateChange();
      return true;
    }

    stop() {
      if (this._timerId !== null) {
        clearInterval(this._timerId);
        this._timerId = null;
      }

      this.isPlaying = false;
      this.currentStep = -1;
      this._visualQueue = [];
      this._lastVisualStep = -1;

      if (this.synthEngine && typeof this.synthEngine.allNotesOff === 'function') {
        try {
          this.synthEngine.allNotesOff();
        } catch (_) {
          // Safeguard against mock or closed audio contexts
        }
      }

      if (typeof this.onStepVisual === 'function') {
        this.onStepVisual(-1);
      }

      this._emitStateChange();
    }

    togglePlay() {
      if (this.isPlaying) {
        this.stop();
      } else {
        this.start();
      }
      return this.isPlaying;
    }

    /**
     * Lookahead tick: schedules all steps whose unswung grid time falls within
     * `audioCtx.currentTime + scheduleAheadTime`.
     *
     * DRIFT-FREE INVARIANT: `_nextStepGridTime` ALWAYS advances by exact
     * unswung `getStepDuration()`. Swing is applied ONLY as an additive offset
     * to `scheduledTime`, so downbeats never drift even when swing changes live.
     */
    _schedulerTick() {
      if (!this.isPlaying || !this.audioCtx) {
        return;
      }

      var horizon = this.audioCtx.currentTime + this.scheduleAheadTime;

      while (this._nextStepGridTime < horizon) {
        var stepIdx = this._nextStepIndex;
        var gridTime = this._nextStepGridTime;
        var scheduledTime = gridTime + this.getSwingOffset(stepIdx);

        this.scheduleStepAt(stepIdx, scheduledTime, gridTime);
        this._visualQueue.push({ step: stepIdx, time: scheduledTime });

        if (this._visualQueue.length > MAX_VISUAL_QUEUE) {
          this._visualQueue.splice(0, this._visualQueue.length - MAX_VISUAL_QUEUE);
        }

        this._nextStepGridTime += this.getStepDuration();
        this._nextStepIndex = (this._nextStepIndex + 1) % this.numSteps;
      }
    }

    /**
     * Trigger all active drum & synth tracks for `stepIndex` at exact `audioTime`.
     */
    scheduleStepAt(stepIndex, audioTime, gridTime) {
      var stepDur = this.getStepDuration();
      var triggeredTracks = [];

      for (var i = 0; i < this.tracks.length; i++) {
        var track = this.tracks[i];
        var trackSteps = this.pattern.steps[track.id];
        var val = (trackSteps && stepIndex >= 0 && stepIndex < trackSteps.length)
          ? trackSteps[stepIndex]
          : 0;

        if (val > 0) {
          var gain = this.getEffectiveTrackGain(track.id);
          if (gain > 0.0001) {
            var isAccent = val >= 2;
            var velocity = isAccent ? 1.15 : 0.88;

            if (track.type === 'drum' && this.drumEngine) {
              this.drumEngine.trigger(track.id, audioTime, velocity, gain);
            } else if (track.type === 'synth' && this.synthEngine) {
              var midi = (this.pattern.bassNotes && stepIndex >= 0 && stepIndex < this.pattern.bassNotes.length)
                ? this.pattern.bassNotes[stepIndex]
                : DEFAULT_BASS_MIDI;
              var gateDur = Math.max(0.05, stepDur * (isAccent ? 0.88 : 0.68));
              this.synthEngine.triggerStep(midi, audioTime, gateDur, velocity, isAccent, gain);
            }

            triggeredTracks.push(track.id);
          }
        }
      }

      if (typeof this.onStepSchedule === 'function') {
        this.onStepSchedule({
          step: stepIndex,
          time: audioTime,
          gridTime: gridTime !== undefined ? gridTime : audioTime,
          triggeredTracks: triggeredTracks
        });
      }
    }

    /**
     * Pull the current playhead step synchronized to `audioCtx.currentTime`
     * (designed to be called on every requestAnimationFrame).
     */
    getVisualStep(nowTime) {
      var now = nowTime !== undefined
        ? nowTime
        : (this.audioCtx ? this.audioCtx.currentTime : 0);

      while (this._visualQueue.length > 0 && this._visualQueue[0].time <= now + VISUAL_LEAD_SEC) {
        var entry = this._visualQueue.shift();
        this.currentStep = entry.step;
      }

      if (this.currentStep !== this._lastVisualStep) {
        this._lastVisualStep = this.currentStep;
        if (typeof this.onStepVisual === 'function') {
          this.onStepVisual(this.currentStep);
        }
      }

      return this.currentStep;
    }

    // -------------------------------------------------------------------------
    // Pattern & Control API
    // -------------------------------------------------------------------------

    setBpm(bpm) {
      var num = Number(bpm);
      if (!Number.isFinite(num)) {
        return this.bpm;
      }
      this.bpm = Math.round(clamp(num, MIN_BPM, MAX_BPM));
      this._emitStateChange();
      return this.bpm;
    }

    setSwing(swing) {
      var num = Number(swing);
      if (!Number.isFinite(num)) {
        return this.swing;
      }
      this.swing = Math.round(clamp(num, MIN_SWING, MAX_SWING));
      this._emitStateChange();
      return this.swing;
    }

    _isValidStep(trackId, stepIndex) {
      return (
        typeof trackId === 'string' &&
        Object.prototype.hasOwnProperty.call(this.pattern.steps, trackId) &&
        typeof stepIndex === 'number' &&
        Number.isInteger(stepIndex) &&
        stepIndex >= 0 &&
        stepIndex < this.numSteps
      );
    }

    toggleStep(trackId, stepIndex) {
      if (!this._isValidStep(trackId, stepIndex)) {
        return 0;
      }
      var cur = this.pattern.steps[trackId][stepIndex];
      var next = cur > 0 ? 0 : 1;
      this.pattern.steps[trackId][stepIndex] = next;
      this._emitStateChange();
      return next;
    }

    setStep(trackId, stepIndex, value) {
      if (!this._isValidStep(trackId, stepIndex)) {
        return 0;
      }
      var next = normalizeStepValue(value);
      this.pattern.steps[trackId][stepIndex] = next;
      this._emitStateChange();
      return next;
    }

    cycleStepAccent(trackId, stepIndex) {
      if (!this._isValidStep(trackId, stepIndex)) {
        return 0;
      }
      var cur = normalizeStepValue(this.pattern.steps[trackId][stepIndex]);
      var next = (cur + 1) % 3;
      this.pattern.steps[trackId][stepIndex] = next;
      this._emitStateChange();
      return next;
    }

    setBassNote(stepIndex, midi) {
      if (
        typeof stepIndex !== 'number' ||
        !Number.isInteger(stepIndex) ||
        stepIndex < 0 ||
        stepIndex >= this.numSteps
      ) {
        return null;
      }
      var current = this.pattern.bassNotes[stepIndex];
      var clamped = parseMidiNote(midi, current);
      this.pattern.bassNotes[stepIndex] = clamped;
      this._emitStateChange();
      return clamped;
    }

    nudgeBassNote(stepIndex, delta) {
      if (
        typeof stepIndex !== 'number' ||
        !Number.isInteger(stepIndex) ||
        stepIndex < 0 ||
        stepIndex >= this.numSteps
      ) {
        return null;
      }
      var current = typeof this.pattern.bassNotes[stepIndex] === 'number'
        ? this.pattern.bassNotes[stepIndex]
        : DEFAULT_BASS_MIDI;
      var stepDelta = Number(delta);
      if (!Number.isFinite(stepDelta)) {
        return current;
      }
      return this.setBassNote(stepIndex, current + stepDelta);
    }

    setTrackVolume(trackId, volume) {
      if (!Object.prototype.hasOwnProperty.call(this.trackState, trackId)) {
        return 0;
      }
      var num = Number(volume);
      if (!Number.isFinite(num)) {
        return this.trackState[trackId].volume;
      }
      var clamped = clamp(num, MIN_VOLUME, MAX_VOLUME);
      this.trackState[trackId].volume = clamped;
      this._emitStateChange();
      return clamped;
    }

    setTrackMute(trackId, muted) {
      if (!Object.prototype.hasOwnProperty.call(this.trackState, trackId)) {
        return false;
      }
      this.trackState[trackId].muted = Boolean(muted);
      this._emitStateChange();
      return this.trackState[trackId].muted;
    }

    toggleTrackMute(trackId) {
      if (!Object.prototype.hasOwnProperty.call(this.trackState, trackId)) {
        return false;
      }
      return this.setTrackMute(trackId, !this.trackState[trackId].muted);
    }

    setTrackSolo(trackId, solo) {
      if (!Object.prototype.hasOwnProperty.call(this.trackState, trackId)) {
        return false;
      }
      this.trackState[trackId].solo = Boolean(solo);
      this._emitStateChange();
      return this.trackState[trackId].solo;
    }

    toggleTrackSolo(trackId) {
      if (!Object.prototype.hasOwnProperty.call(this.trackState, trackId)) {
        return false;
      }
      return this.setTrackSolo(trackId, !this.trackState[trackId].solo);
    }

    getEffectiveTrackGain(trackId) {
      var state = this.trackState[trackId];
      if (!state) {
        return 0;
      }
      if (state.muted) {
        return 0;
      }

      var anySolo = false;
      for (var i = 0; i < this.tracks.length; i++) {
        var trState = this.trackState[this.tracks[i].id];
        if (trState && trState.solo === true) {
          anySolo = true;
          break;
        }
      }

      if (anySolo && !state.solo) {
        return 0;
      }

      return state.volume;
    }

    clearPattern() {
      for (var i = 0; i < this.tracks.length; i++) {
        this.pattern.steps[this.tracks[i].id] = createZeroArray(this.numSteps);
      }
      this.activePresetId = null;
      this._emitStateChange();
    }

    randomizePattern() {
      var raw = typeof TR808.generateRandomPattern === 'function'
        ? TR808.generateRandomPattern()
        : createFallbackRandomPattern(this.tracks, this.numSteps);

      this.pattern = this._normalizePattern(raw);
      this.activePresetId = null;
      this._emitStateChange();
      return this.pattern;
    }

    loadPreset(idOrIndex) {
      var preset = null;
      if (typeof TR808.getPresetById === 'function') {
        preset = TR808.getPresetById(idOrIndex);
      } else if (Array.isArray(TR808.PRESETS)) {
        if (typeof idOrIndex === 'number' && idOrIndex >= 0 && idOrIndex < TR808.PRESETS.length) {
          preset = TR808.PRESETS[idOrIndex];
        } else if (typeof idOrIndex === 'string') {
          for (var pIdx = 0; pIdx < TR808.PRESETS.length; pIdx++) {
            if (TR808.PRESETS[pIdx] && TR808.PRESETS[pIdx].id === idOrIndex) {
              preset = TR808.PRESETS[pIdx];
              break;
            }
          }
        }
      }

      if (!preset || typeof preset !== 'object') {
        return null;
      }

      var rawPattern = {
        steps: preset.steps || (preset.pattern && preset.pattern.steps) || {},
        bassNotes: preset.bassNotes || (preset.pattern && preset.pattern.bassNotes) || []
      };
      this.pattern = this._normalizePattern(rawPattern);

      if (preset.bpm !== undefined && Number.isFinite(Number(preset.bpm))) {
        this.bpm = Math.round(clamp(Number(preset.bpm), MIN_BPM, MAX_BPM));
      }
      if (preset.swing !== undefined && Number.isFinite(Number(preset.swing))) {
        this.swing = Math.round(clamp(Number(preset.swing), MIN_SWING, MAX_SWING));
      }

      this.activePresetId = preset.id !== undefined ? preset.id : null;

      // Reset mutes/solos and apply preset volumes (falling back to track defaultVolume)
      var presetVolumes = preset.volumes && typeof preset.volumes === 'object' ? preset.volumes : null;
      for (var i = 0; i < this.tracks.length; i++) {
        var tr = this.tracks[i];
        var state = this.trackState[tr.id];
        if (!state) {
          state = { volume: DEFAULT_VOLUME, muted: false, solo: false };
          this.trackState[tr.id] = state;
        }
        state.muted = false;
        state.solo = false;

        var defaultVol = typeof tr.defaultVolume === 'number' && Number.isFinite(tr.defaultVolume)
          ? clamp(tr.defaultVolume, MIN_VOLUME, MAX_VOLUME)
          : DEFAULT_VOLUME;

        if (presetVolumes && Object.prototype.hasOwnProperty.call(presetVolumes, tr.id)) {
          var vNum = Number(presetVolumes[tr.id]);
          state.volume = Number.isFinite(vNum) ? clamp(vNum, MIN_VOLUME, MAX_VOLUME) : defaultVol;
        } else {
          state.volume = defaultVol;
        }
      }

      // Apply synth patch immediately if engine is attached, or defer until attachAudio()
      if (preset.synthPatch && typeof preset.synthPatch === 'object') {
        if (this.synthEngine && typeof this.synthEngine.setPatch === 'function') {
          this.synthEngine.setPatch(preset.synthPatch);
          this._pendingSynthPatch = null;
        } else {
          this._pendingSynthPatch = Object.assign({}, preset.synthPatch);
        }
      } else {
        this._pendingSynthPatch = null;
      }

      this._emitStateChange();
      return preset;
    }

    getStateSnapshot() {
      var stepsCopy = {};
      var stepKeys = Object.keys(this.pattern.steps);
      for (var i = 0; i < stepKeys.length; i++) {
        var k = stepKeys[i];
        stepsCopy[k] = this.pattern.steps[k].slice();
      }

      var trackStateCopy = {};
      var trackKeys = Object.keys(this.trackState);
      for (var j = 0; j < trackKeys.length; j++) {
        var tk = trackKeys[j];
        var st = this.trackState[tk];
        trackStateCopy[tk] = {
          volume: st.volume,
          muted: st.muted,
          solo: st.solo
        };
      }

      return {
        bpm: this.bpm,
        swing: this.swing,
        isPlaying: this.isPlaying,
        currentStep: this.currentStep,
        activePresetId: this.activePresetId,
        pattern: {
          steps: stepsCopy,
          bassNotes: this.pattern.bassNotes.slice()
        },
        trackState: trackStateCopy
      };
    }

    _emitStateChange() {
      if (typeof this.onStateChange === 'function') {
        this.onStateChange(this.getStateSnapshot());
      }
    }
  }

  TR808.Sequencer = Sequencer;
})(window.TR808 = window.TR808 || {});
