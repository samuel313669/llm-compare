/**
 * TR-808 Workstation — Module 1B: Analog Synthesizer & Acid Bass Engine
 * Pure Vanilla JS + Web Audio API (zero external dependencies, single-file safe)
 *
 * Exports on window.TR808:
 *   - TR808.midiToFreq(midi)
 *   - TR808.noteNameToMidi(name)
 *   - TR808.midiToNoteName(midi)
 *   - TR808.SynthEngine
 */
(function (TR808) {
  'use strict';

  var EPSILON = 0.0001;
  var MAX_POLY_VOICES = 10;
  var RETRIGGER_FADE_SEC = 0.008;
  var SEQ_CHOKE_FADE_SEC = 0.010;
  var PARAM_SMOOTH_TAU = 0.015;

  var NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var BASE_PITCH_CLASS = {
    C: 0,
    D: 2,
    E: 4,
    F: 5,
    G: 7,
    A: 9,
    B: 11
  };
  var NOTE_REGEX = /^\s*([A-Ga-g])([#b\u266F\u266D]?)(-?\d+)\s*$/;

  var VALID_WAVEFORMS = {
    sawtooth: true,
    square: true,
    triangle: true
  };

  var PARAM_RANGES = {
    cutoff: { min: 60, max: 12000 },
    resonance: { min: 0.5, max: 22 },
    filterEnv: { min: 0, max: 1 },
    attack: { min: 0.002, max: 1.5 },
    decay: { min: 0.02, max: 2.0 },
    sustain: { min: 0.0, max: 1.0 },
    release: { min: 0.02, max: 2.5 },
    level: { min: 0.0, max: 1.2 }
  };

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  /**
   * Convert a note name string (e.g. 'C2', 'C#3', 'Db3', 'A4', 'F#1')
   * into a MIDI note number (C4 = 60, A4 = 69).
   * Returns null if the input cannot be parsed.
   */
  function noteNameToMidi(name) {
    if (typeof name === 'number') {
      return Number.isFinite(name) ? Math.round(name) : null;
    }
    if (typeof name !== 'string') {
      return null;
    }
    var match = NOTE_REGEX.exec(name);
    if (!match) {
      return null;
    }
    var letter = match[1].toUpperCase();
    var accidental = match[2];
    var octave = parseInt(match[3], 10);
    var pitchClass = BASE_PITCH_CLASS[letter];
    if (accidental === '#' || accidental === '\u266F') {
      pitchClass += 1;
    } else if (accidental === 'b' || accidental === '\u266D') {
      pitchClass -= 1;
    }
    return (octave + 1) * 12 + pitchClass;
  }

  /**
   * Convert a MIDI note number to a sharp note name (e.g. 36 -> 'C2', 39 -> 'D#2', 69 -> 'A4').
   */
  function midiToNoteName(midi) {
    var n = Number(midi);
    if (!Number.isFinite(n)) {
      return '';
    }
    var rounded = Math.round(n);
    var octave = Math.floor(rounded / 12) - 1;
    var pitchClass = ((rounded % 12) + 12) % 12;
    return NOTE_NAMES_SHARP[pitchClass] + octave;
  }

  /**
   * Convert a MIDI note number (or note name string) to frequency in Hz (A4 = 69 -> 440 Hz).
   */
  function midiToFreq(midi) {
    var num = typeof midi === 'string' && isNaN(Number(midi))
      ? noteNameToMidi(midi)
      : Number(midi);
    if (num === null || !Number.isFinite(num)) {
      return NaN;
    }
    return 440 * Math.pow(2, (num - 69) / 12);
  }

  function resolveMidi(midi) {
    if (typeof midi === 'number') {
      return Number.isFinite(midi) ? Math.round(midi) : null;
    }
    if (typeof midi === 'string') {
      var trimmed = midi.trim();
      if (trimmed !== '' && !isNaN(Number(trimmed))) {
        return Math.round(Number(trimmed));
      }
      return noteNameToMidi(trimmed);
    }
    return null;
  }

  /**
   * Safely cancel future AudioParam events and hold current value at `time`,
   * falling back to analytical cancel+anchor on engines without cancelAndHoldAtTime.
   */
  function cancelAndHold(param, time, fallbackValue) {
    if (typeof param.cancelAndHoldAtTime === 'function') {
      try {
        param.cancelAndHoldAtTime(time);
        return;
      } catch (_) {
        // Fall through to manual cancel + anchor
      }
    }
    param.cancelScheduledValues(time);
    param.setValueAtTime(fallbackValue, time);
  }

  function computeFilterEnvPeak(cutoff, filterEnv, maxFreq) {
    var rawPeak = cutoff + filterEnv * (12000 - cutoff) * 0.75;
    return clamp(rawPeak, cutoff, maxFreq);
  }

  /**
   * Analytical fallback estimator for a voice's amplitude at time `t`.
   */
  function estimateVoiceAmpAt(voice, t) {
    if (t <= voice.startTime) {
      return EPSILON;
    }
    var attackEnd = voice.startTime + voice._attack;
    var decayEnd = attackEnd + voice._decay;

    if (voice._gateOff !== null && t > voice._gateOff) {
      var relEnd = voice._gateOff + voice._release;
      if (t >= relEnd) {
        return EPSILON;
      }
      var relFrac = (t - voice._gateOff) / voice._release;
      var startRel = Math.max(EPSILON, voice._gateAmpVal);
      return Math.max(EPSILON, startRel * Math.pow(EPSILON / startRel, relFrac));
    }

    if (t <= attackEnd) {
      var attFrac = (t - voice.startTime) / voice._attack;
      return Math.max(EPSILON, EPSILON + (voice._peak - EPSILON) * attFrac);
    }
    if (t < decayEnd) {
      var decFrac = (t - attackEnd) / voice._decay;
      return Math.max(EPSILON, voice._peak * Math.pow(voice._sustainLevel / voice._peak, decFrac));
    }
    return Math.max(EPSILON, voice._sustainLevel);
  }

  /**
   * Analytical fallback estimator for a voice's filter cutoff frequency at time `t`.
   */
  function estimateVoiceFilterAt(voice, t) {
    var base = voice._baseCutoff;
    var peak = voice._envPeak;
    if (t <= voice.startTime || peak <= base) {
      return base;
    }
    var attackEnd = voice.startTime + voice._attack;
    var decayEnd = attackEnd + voice._decay;

    if (voice._gateOff !== null && t > voice._gateOff) {
      if (t >= voice._filterEnvEndTime) {
        return base;
      }
      var relDur = Math.max(0.001, voice._filterEnvEndTime - voice._gateOff);
      var relFrac = clamp((t - voice._gateOff) / relDur, 0, 1);
      var gateFreq = Math.max(base, voice._gateFilterVal);
      return Math.max(base, gateFreq * Math.pow(base / gateFreq, relFrac));
    }

    if (t <= attackEnd) {
      var attFrac = (t - voice.startTime) / voice._attack;
      return base + (peak - base) * attFrac;
    }
    if (t < decayEnd) {
      var decFrac = (t - attackEnd) / voice._decay;
      return Math.max(base, peak * Math.pow(base / peak, decFrac));
    }
    return base;
  }

  /**
   * Polyphonic Analog Synthesizer & Monophonic Acid Bass Sequencer Engine.
   */
  class SynthEngine {
    constructor(audioCtx, destinationNode) {
      this.ctx = audioCtx;
      this.params = {
        waveform: 'sawtooth',
        cutoff: 1400,
        resonance: 5.5,
        filterEnv: 0.45,
        attack: 0.008,
        decay: 0.24,
        sustain: 0.38,
        release: 0.18,
        level: 0.75
      };

      this.maxVoices = MAX_POLY_VOICES;
      this.outputGain = audioCtx.createGain();
      this.outputGain.gain.value = this.params.level;
      this.outputGain.connect(destinationNode || audioCtx.destination);

      this.activeVoices = new Map();
      this._releasingVoices = new Set();
      this._seqVoice = null;
      this._seqVoices = new Set();
    }

    _getMaxFilterFreq() {
      var nyquistGuard = (this.ctx.sampleRate || 44100) * 0.45;
      return Math.min(18000, nyquistGuard);
    }

    _attachCleanup(voice, isSeq) {
      var self = this;
      voice.osc.onended = function () {
        voice._ended = true;
        try { voice.osc.disconnect(); } catch (_) {}
        try { voice.filter.disconnect(); } catch (_) {}
        try { voice.ampGain.disconnect(); } catch (_) {}

        if (isSeq) {
          self._seqVoices.delete(voice);
          if (self._seqVoice === voice) {
            self._seqVoice = null;
          }
        } else {
          self._releasingVoices.delete(voice);
          if (self.activeVoices.get(voice.midi) === voice) {
            self.activeVoices.delete(voice.midi);
          }
        }
      };
    }

    _quickReleaseVoice(voice, time, fadeSec, isSeq) {
      if (!voice || voice.released || voice._ended) {
        return;
      }
      voice.released = true;

      if (!isSeq) {
        if (this.activeVoices.get(voice.midi) === voice) {
          this.activeVoices.delete(voice.midi);
        }
        this._releasingVoices.add(voice);
      }

      var fadeStart = Math.max(this.ctx.currentTime, time, voice.startTime + 0.001);
      if (voice._releaseEndTime !== null && fadeStart >= voice._releaseEndTime) {
        return;
      }
      var fadeEnd = fadeStart + fadeSec;
      var ampFallback = estimateVoiceAmpAt(voice, fadeStart);

      cancelAndHold(voice.ampGain.gain, fadeStart, ampFallback);
      voice.ampGain.gain.exponentialRampToValueAtTime(EPSILON, fadeEnd);
      voice.ampGain.gain.linearRampToValueAtTime(0, fadeEnd + 0.004);
      voice._releaseEndTime = fadeEnd;

      var newStopTime = fadeEnd + 0.015;
      if (voice._stopTime === null || newStopTime < voice._stopTime) {
        voice._stopTime = newStopTime;
        try {
          voice.osc.stop(newStopTime);
        } catch (_) {
          // Already stopped or single-stop engine; gain is already faded to 0
        }
      }
    }

    _findOldestLiveVoice() {
      var oldest = null;
      this.activeVoices.forEach(function (voice) {
        if (!oldest || voice.startTime < oldest.startTime) {
          oldest = voice;
        }
      });
      return oldest;
    }

    _scheduleFilterEnvelopeOnVoice(voice, baseCutoff, filterEnv, t, gateOff, release) {
      var maxFreq = this._getMaxFilterFreq();
      var cutoff = clamp(baseCutoff, PARAM_RANGES.cutoff.min, maxFreq);
      var envPeak = computeFilterEnvPeak(cutoff, filterEnv, maxFreq);
      var attack = voice._attack;
      var decay = voice._decay;
      var attackEnd = t + attack;
      var decayEnd = attackEnd + decay;
      var freqParam = voice.filter.frequency;

      voice._baseCutoff = cutoff;
      voice._envPeak = envPeak;

      freqParam.setValueAtTime(cutoff, t);

      if (gateOff === null) {
        // Sustained polyphonic live note
        freqParam.linearRampToValueAtTime(envPeak, attackEnd);
        freqParam.exponentialRampToValueAtTime(cutoff, decayEnd);
        voice._filterEnvEndTime = decayEnd;
        voice._gateFilterVal = cutoff;
        return;
      }

      // Gated sequencer step: construct exact piecewise filter trajectory up to gateOff
      if (gateOff >= decayEnd) {
        freqParam.linearRampToValueAtTime(envPeak, attackEnd);
        freqParam.exponentialRampToValueAtTime(cutoff, decayEnd);
        voice._filterEnvEndTime = decayEnd;
        voice._gateFilterVal = cutoff;
      } else if (gateOff > attackEnd) {
        var decFrac = (gateOff - attackEnd) / decay;
        var gateFreq = Math.max(cutoff, envPeak * Math.pow(cutoff / envPeak, decFrac));
        freqParam.linearRampToValueAtTime(envPeak, attackEnd);
        freqParam.exponentialRampToValueAtTime(gateFreq, gateOff);
        freqParam.exponentialRampToValueAtTime(cutoff, gateOff + release);
        voice._filterEnvEndTime = gateOff + release;
        voice._gateFilterVal = gateFreq;
      } else {
        var attFrac = clamp((gateOff - t) / attack, 0, 1);
        var attGateFreq = Math.max(cutoff, cutoff + (envPeak - cutoff) * attFrac);
        freqParam.linearRampToValueAtTime(attGateFreq, gateOff);
        freqParam.exponentialRampToValueAtTime(cutoff, gateOff + release);
        voice._filterEnvEndTime = gateOff + release;
        voice._gateFilterVal = attGateFreq;
      }
    }

    /**
     * Trigger a polyphonic live synthesizer voice.
     */
    noteOn(midi, time, velocity) {
      var midiNum = resolveMidi(midi);
      if (midiNum === null) {
        return null;
      }

      var rawVel = velocity === undefined ? 0.85 : Number(velocity);
      if (!Number.isFinite(rawVel) || rawVel <= 0) {
        return null;
      }
      var vel = clamp(rawVel, 0.01, 1.0);

      var rawTime = time === undefined ? this.ctx.currentTime : Number(time);
      var t = Math.max(this.ctx.currentTime, Number.isFinite(rawTime) ? rawTime : this.ctx.currentTime);

      // Re-trigger same note cleanly with 8ms fade
      var existing = this.activeVoices.get(midiNum);
      if (existing) {
        this._quickReleaseVoice(existing, t, RETRIGGER_FADE_SEC, false);
      }

      // Oldest-voice stealing when exceeding 10-voice polyphony
      while (this.activeVoices.size >= this.maxVoices) {
        var oldest = this._findOldestLiveVoice();
        if (!oldest) {
          break;
        }
        this._quickReleaseVoice(oldest, t, RETRIGGER_FADE_SEC, false);
      }

      var p = this.params;
      var osc = this.ctx.createOscillator();
      var filter = this.ctx.createBiquadFilter();
      var ampGain = this.ctx.createGain();

      osc.type = p.waveform;
      osc.frequency.setValueAtTime(midiToFreq(midiNum), t);

      filter.type = 'lowpass';
      filter.Q.setValueAtTime(p.resonance, t);
      filter.frequency.value = p.cutoff;

      // Polyphonic headroom peak scaling
      var peak = Math.max(EPSILON, vel * 0.42);
      var sustainLevel = Math.max(EPSILON, peak * p.sustain);
      var attack = p.attack;
      var decay = p.decay;

      ampGain.gain.value = EPSILON;
      ampGain.gain.setValueAtTime(EPSILON, t);
      ampGain.gain.linearRampToValueAtTime(peak, t + attack);
      ampGain.gain.exponentialRampToValueAtTime(sustainLevel, t + attack + decay);

      osc.connect(filter);
      filter.connect(ampGain);
      ampGain.connect(this.outputGain);

      var voice = {
        midi: midiNum,
        osc: osc,
        filter: filter,
        ampGain: ampGain,
        startTime: t,
        released: false,
        _attack: attack,
        _decay: decay,
        _peak: peak,
        _sustainLevel: sustainLevel,
        _baseCutoff: p.cutoff,
        _envPeak: p.cutoff,
        _filterEnv: p.filterEnv,
        _filterEnvEndTime: t + attack + decay,
        _gateOff: null,
        _gateAmpVal: sustainLevel,
        _gateFilterVal: p.cutoff,
        _release: p.release,
        _releaseEndTime: null,
        _stopTime: null,
        _ended: false
      };

      this._scheduleFilterEnvelopeOnVoice(voice, p.cutoff, p.filterEnv, t, null, p.release);
      this._attachCleanup(voice, false);

      osc.start(t);
      this.activeVoices.set(midiNum, voice);
      return voice;
    }

    /**
     * Release an active polyphonic voice with its ADSR release tail.
     */
    noteOff(midi, time) {
      var midiNum = resolveMidi(midi);
      if (midiNum === null) {
        return;
      }

      var voice = this.activeVoices.get(midiNum);
      if (!voice || voice.released) {
        return;
      }

      voice.released = true;
      this.activeVoices.delete(midiNum);
      this._releasingVoices.add(voice);

      var rawTime = time === undefined ? this.ctx.currentTime : Number(time);
      var requested = Number.isFinite(rawTime) ? rawTime : this.ctx.currentTime;
      var t = Math.max(this.ctx.currentTime, requested, voice.startTime + 0.002);
      var release = this.params.release;

      var ampFallback = estimateVoiceAmpAt(voice, t);
      cancelAndHold(voice.ampGain.gain, t, ampFallback);
      voice.ampGain.gain.exponentialRampToValueAtTime(EPSILON, t + release);
      voice.ampGain.gain.linearRampToValueAtTime(0, t + release + 0.015);

      if (t < voice._filterEnvEndTime) {
        var filterFallback = estimateVoiceFilterAt(voice, t);
        var targetCutoff = clamp(this.params.cutoff, PARAM_RANGES.cutoff.min, this._getMaxFilterFreq());
        cancelAndHold(voice.filter.frequency, t, filterFallback);
        voice.filter.frequency.exponentialRampToValueAtTime(targetCutoff, t + release);
        voice._filterEnvEndTime = t + release;
      }

      voice._releaseEndTime = t + release;
      voice._stopTime = t + release + 0.05;

      try {
        voice.osc.stop(voice._stopTime);
      } catch (_) {
        // Ignore if oscillator has already stopped
      }
    }

    /**
     * Release all currently held polyphonic voices.
     */
    allNotesOff(time) {
      var t = time === undefined ? this.ctx.currentTime : time;
      var activeKeys = Array.from(this.activeVoices.keys());
      for (var i = 0; i < activeKeys.length; i++) {
        this.noteOff(activeKeys[i], t);
      }
    }

    /**
     * Trigger a monophonic Acid Bass step for the 16-step sequencer.
     */
    triggerStep(midi, time, durationSec, velocity, accent, trackGain) {
      var gainScale = trackGain === undefined ? 1.0 : Number(trackGain);
      var rawVel = velocity === undefined ? 0.9 : Number(velocity);
      if (!Number.isFinite(gainScale) || !Number.isFinite(rawVel) || gainScale <= 0.0001 || rawVel <= 0) {
        return null;
      }

      var midiNum = resolveMidi(midi);
      if (midiNum === null) {
        return null;
      }

      var rawTime = time === undefined ? this.ctx.currentTime : Number(time);
      var t = Math.max(this.ctx.currentTime, Number.isFinite(rawTime) ? rawTime : this.ctx.currentTime);
      var dur = Math.max(0.03, Number.isFinite(Number(durationSec)) ? Number(durationSec) : 0.14);
      var isAccent = Boolean(accent);
      var vel = clamp(rawVel, 0.01, 1.25);
      var trackLvl = clamp(gainScale, 0, 1.5);

      // Tightly choke previous sequencer bass note (10ms fade) if still sounding at `t`
      if (
        this._seqVoice &&
        !this._seqVoice.released &&
        !this._seqVoice._ended &&
        (this._seqVoice._releaseEndTime === null || t < this._seqVoice._releaseEndTime)
      ) {
        this._quickReleaseVoice(this._seqVoice, t, SEQ_CHOKE_FADE_SEC, true);
      }

      var p = this.params;
      var osc = this.ctx.createOscillator();
      var filter = this.ctx.createBiquadFilter();
      var ampGain = this.ctx.createGain();

      osc.type = p.waveform;
      osc.frequency.setValueAtTime(midiToFreq(midiNum), t);

      var stepResonance = isAccent
        ? Math.min(PARAM_RANGES.resonance.max, p.resonance * 1.12)
        : p.resonance;

      filter.type = 'lowpass';
      filter.Q.setValueAtTime(stepResonance, t);
      filter.frequency.value = p.cutoff;

      // Compute step envelope levels and exact piecewise trajectory around gateOff
      var accentBoost = isAccent ? 1.18 : 1.0;
      var peak = Math.max(EPSILON, Math.min(0.85, vel * trackLvl * 0.48 * accentBoost));
      var sustainLevel = Math.max(EPSILON, peak * p.sustain);
      var attack = p.attack;
      var decay = p.decay;
      var release = p.release;
      var gateOff = t + dur;
      var attackEnd = t + attack;
      var decayEnd = attackEnd + decay;
      var gateAmpVal;

      ampGain.gain.value = EPSILON;
      ampGain.gain.setValueAtTime(EPSILON, t);

      if (gateOff >= decayEnd) {
        gateAmpVal = sustainLevel;
        ampGain.gain.linearRampToValueAtTime(peak, attackEnd);
        ampGain.gain.exponentialRampToValueAtTime(sustainLevel, decayEnd);
        ampGain.gain.setValueAtTime(sustainLevel, gateOff);
      } else if (gateOff > attackEnd) {
        var decFrac = (gateOff - attackEnd) / decay;
        gateAmpVal = Math.max(EPSILON, peak * Math.pow(sustainLevel / peak, decFrac));
        ampGain.gain.linearRampToValueAtTime(peak, attackEnd);
        ampGain.gain.exponentialRampToValueAtTime(gateAmpVal, gateOff);
      } else {
        var attFrac = clamp((gateOff - t) / attack, 0, 1);
        gateAmpVal = Math.max(EPSILON, EPSILON + (peak - EPSILON) * attFrac);
        ampGain.gain.linearRampToValueAtTime(gateAmpVal, gateOff);
      }

      ampGain.gain.exponentialRampToValueAtTime(EPSILON, gateOff + release);
      ampGain.gain.linearRampToValueAtTime(0, gateOff + release + 0.015);

      osc.connect(filter);
      filter.connect(ampGain);
      ampGain.connect(this.outputGain);

      // Boost filter envelope depth on accented steps for classic acid bite
      var stepFilterEnv = isAccent
        ? Math.min(1.0, p.filterEnv * 1.35 + 0.18)
        : p.filterEnv;

      var voice = {
        midi: midiNum,
        osc: osc,
        filter: filter,
        ampGain: ampGain,
        startTime: t,
        released: false,
        _attack: attack,
        _decay: decay,
        _peak: peak,
        _sustainLevel: sustainLevel,
        _baseCutoff: p.cutoff,
        _envPeak: p.cutoff,
        _filterEnv: stepFilterEnv,
        _filterEnvEndTime: decayEnd,
        _gateOff: gateOff,
        _gateAmpVal: gateAmpVal,
        _gateFilterVal: p.cutoff,
        _release: release,
        _releaseEndTime: gateOff + release,
        _stopTime: gateOff + release + 0.05,
        _ended: false
      };

      this._scheduleFilterEnvelopeOnVoice(voice, p.cutoff, stepFilterEnv, t, gateOff, release);
      this._attachCleanup(voice, true);

      osc.start(t);
      osc.stop(voice._stopTime);

      this._seqVoice = voice;
      this._seqVoices.add(voice);
      return voice;
    }

    _forEachSoundingVoice(callback) {
      var now = this.ctx.currentTime;
      var visited = new Set();

      function visit(voice) {
        if (!voice || voice._ended || visited.has(voice)) {
          return;
        }
        if (voice._stopTime !== null && now >= voice._stopTime) {
          return;
        }
        visited.add(voice);
        callback(voice);
      }

      this.activeVoices.forEach(visit);
      this._releasingVoices.forEach(visit);
      visit(this._seqVoice);
      this._seqVoices.forEach(visit);
    }

    /**
     * Validate, clamp, store a synth parameter and smoothly update active voices.
     */
    setParam(name, value) {
      var now = this.ctx.currentTime;

      if (name === 'waveform') {
        if (typeof value !== 'string') {
          return this.params.waveform;
        }
        var wave = value.trim().toLowerCase();
        if (!VALID_WAVEFORMS[wave]) {
          return this.params.waveform;
        }
        this.params.waveform = wave;
        this._forEachSoundingVoice(function (voice) {
          try {
            voice.osc.type = wave;
          } catch (_) {}
        });
        return wave;
      }

      var range = PARAM_RANGES[name];
      if (!range) {
        return undefined;
      }

      var num = Number(value);
      if (!Number.isFinite(num)) {
        return this.params[name];
      }

      var clamped = clamp(num, range.min, range.max);
      this.params[name] = clamped;

      if (name === 'level') {
        this.outputGain.gain.setTargetAtTime(clamped, now, PARAM_SMOOTH_TAU);
      } else if (name === 'cutoff') {
        var self = this;
        var safeCutoff = clamp(clamped, range.min, this._getMaxFilterFreq());
        this._forEachSoundingVoice(function (voice) {
          if (now < voice._filterEnvEndTime) {
            if (voice.startTime <= now) {
              var fallbackFreq = estimateVoiceFilterAt(voice, now);
              cancelAndHold(voice.filter.frequency, now, fallbackFreq);
              voice._baseCutoff = safeCutoff;
              voice._filterEnvEndTime = now;
              voice.filter.frequency.setTargetAtTime(safeCutoff, now, PARAM_SMOOTH_TAU);
            } else {
              // Lookahead-scheduled future voice: update baseline and rebuild its envelope
              voice.filter.frequency.cancelScheduledValues(now);
              voice.filter.frequency.setTargetAtTime(safeCutoff, now, PARAM_SMOOTH_TAU);
              self._scheduleFilterEnvelopeOnVoice(
                voice,
                safeCutoff,
                voice._filterEnv,
                voice.startTime,
                voice._gateOff,
                voice._release
              );
            }
          } else {
            voice._baseCutoff = safeCutoff;
            voice.filter.frequency.setTargetAtTime(safeCutoff, now, PARAM_SMOOTH_TAU);
          }
        });
      } else if (name === 'resonance') {
        this._forEachSoundingVoice(function (voice) {
          voice.filter.Q.setTargetAtTime(clamped, now, PARAM_SMOOTH_TAU);
        });
      }

      return clamped;
    }

    /**
     * Apply multiple synth parameters at once via setParam.
     */
    setPatch(patchObj) {
      if (!patchObj || typeof patchObj !== 'object') {
        return;
      }
      var keys = Object.keys(patchObj);
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        if (key === 'waveform' || Object.prototype.hasOwnProperty.call(PARAM_RANGES, key)) {
          this.setParam(key, patchObj[key]);
        }
      }
    }

    /**
     * Return a shallow copy of current synth parameters.
     */
    getParams() {
      return Object.assign({}, this.params);
    }
  }

  TR808.midiToFreq = midiToFreq;
  TR808.noteNameToMidi = noteNameToMidi;
  TR808.midiToNoteName = midiToNoteName;
  TR808.SynthEngine = SynthEngine;
})(window.TR808 = window.TR808 || {});
