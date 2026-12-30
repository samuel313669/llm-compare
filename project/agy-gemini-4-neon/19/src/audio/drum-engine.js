(function (TR808) {
  'use strict';

  var VOICE_ALIASES = {
    kick: 'kick',
    bd: 'kick',
    snare: 'snare',
    sd: 'snare',
    closedHat: 'closedHat',
    closedhat: 'closedHat',
    ch: 'closedHat',
    openHat: 'openHat',
    openhat: 'openHat',
    oh: 'openHat',
    clap: 'clap',
    cp: 'clap',
    cowbell: 'cowbell',
    cb: 'cowbell'
  };

  var PARAM_BOUNDS = {
    kick: {
      pitchStart: [50, 400],
      pitchEnd: [20, 120],
      pitchDecay: [0.005, 0.3],
      decay: [0.05, 2.0],
      tone: [0, 1],
      level: [0, 1.5]
    },
    snare: {
      tone: [80, 450],
      snappy: [0, 1.5],
      decay: [0.04, 0.8],
      level: [0, 1.5]
    },
    closedHat: {
      decay: [0.015, 0.3],
      tone: [3000, 16000],
      level: [0, 1.5]
    },
    openHat: {
      decay: [0.08, 1.5],
      tone: [3000, 16000],
      level: [0, 1.5]
    },
    clap: {
      decay: [0.04, 0.8],
      spread: [0.004, 0.03],
      tone: [400, 3500],
      level: [0, 1.5]
    },
    cowbell: {
      decay: [0.04, 1.0],
      level: [0, 1.5]
    }
  };

  // Classic Roland TR-808 6-oscillator metallic cymbal/hat cluster (Hz)
  var METAL_OSC_FREQS = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function normalizeVoiceId(id) {
    if (typeof id !== 'string') return null;
    if (Object.prototype.hasOwnProperty.call(VOICE_ALIASES, id)) {
      return VOICE_ALIASES[id];
    }
    var lower = id.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(VOICE_ALIASES, lower)) {
      return VOICE_ALIASES[lower];
    }
    return null;
  }

  function makeWarmSaturationCurve(drive, numSamples) {
    var samples = numSamples || 4097; // Odd count guarantees exact 0.0 at midpoint (zero DC offset)
    var curve = new Float32Array(samples);
    var amount = typeof drive === 'number' && drive > 0 ? drive : 1.35;
    var last = samples - 1;
    for (var i = 0; i < samples; i++) {
      var x = (i * 2) / last - 1;
      curve[i] = Math.tanh(amount * x);
    }
    return curve;
  }

  /**
   * Creates the TR-808 master audio bus compatible with both live AudioContext
   * and OfflineAudioContext.
   *
   * Chain:
   * input (GainNode) -> saturator (WaveShaperNode) -> compressor (DynamicsCompressorNode)
   * -> masterGain (GainNode) -> analyser (AnalyserNode) -> audioCtx.destination
   */
  function createAudioBus(audioCtx) {
    if (!audioCtx) {
      throw new Error('TR808.createAudioBus requires a valid AudioContext or OfflineAudioContext.');
    }

    var input = audioCtx.createGain();
    input.gain.value = 1.0;

    var saturator = audioCtx.createWaveShaper();
    saturator.curve = makeWarmSaturationCurve(1.35, 4097);
    saturator.oversample = '2x';

    var compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 12;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.15;

    var masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.85;

    var analyser = audioCtx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.82;

    input.connect(saturator);
    saturator.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(audioCtx.destination);

    var isOffline =
      typeof OfflineAudioContext !== 'undefined' &&
      audioCtx instanceof OfflineAudioContext;

    function setMasterVolume(v) {
      var num = Number(v);
      if (isNaN(num)) return;
      var clamped = clamp(num, 0, 1.2);
      var now = audioCtx.currentTime;
      if (isOffline) {
        masterGain.gain.setValueAtTime(clamped, now);
      } else {
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(masterGain.gain.value, now);
        masterGain.gain.setTargetAtTime(clamped, now, 0.015);
      }
    }

    return {
      ctx: audioCtx,
      input: input,
      saturator: saturator,
      compressor: compressor,
      masterGain: masterGain,
      analyser: analyser,
      setMasterVolume: setMasterVolume
    };
  }

  /**
   * Pure Web Audio API TR-808 Drum Synthesizer Engine.
   * Zero external audio files — every voice is synthesized in real time.
   */
  class DrumEngine {
    constructor(audioCtx, destinationNode) {
      if (!audioCtx) {
        throw new Error('TR808.DrumEngine requires a valid AudioContext or OfflineAudioContext.');
      }

      this.ctx = audioCtx;
      this.destination = destinationNode || audioCtx.destination;
      this.noiseBuffer = this._createNoiseBuffer(2.0);
      this._activeOpenHats = [];

      this.params = {
        kick: { pitchStart: 150, pitchEnd: 45, pitchDecay: 0.055, decay: 0.55, tone: 0.5, level: 1.0 },
        snare: { tone: 185, snappy: 0.85, decay: 0.22, level: 0.9 },
        closedHat: { decay: 0.055, tone: 8500, level: 0.72 },
        openHat: { decay: 0.38, tone: 8200, level: 0.72 },
        clap: { decay: 0.20, spread: 0.011, tone: 1150, level: 0.85 },
        cowbell: { decay: 0.26, level: 0.65 }
      };
    }

    _createNoiseBuffer(durationSec) {
      var sampleRate = this.ctx.sampleRate || 44100;
      var length = Math.max(1, Math.floor(sampleRate * durationSec));
      var buffer = this.ctx.createBuffer(1, length, sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    _safeTime(time) {
      var now = this.ctx.currentTime;
      if (typeof time !== 'number' || isNaN(time) || time < now) {
        return now;
      }
      return time;
    }

    _clampFreq(freq) {
      var maxFreq = (this.ctx.sampleRate || 44100) * 0.46;
      return clamp(freq, 20, maxFreq);
    }

    _randomNoiseOffset() {
      return Math.random() * 1.5;
    }

    setParam(voice, param, value) {
      var voiceKey = normalizeVoiceId(voice);
      if (!voiceKey || !this.params[voiceKey]) return false;
      if (!Object.prototype.hasOwnProperty.call(this.params[voiceKey], param)) return false;

      var num = Number(value);
      if (isNaN(num)) return false;

      var bounds = PARAM_BOUNDS[voiceKey] && PARAM_BOUNDS[voiceKey][param];
      if (bounds) {
        num = clamp(num, bounds[0], bounds[1]);
      }

      this.params[voiceKey][param] = num;
      return true;
    }

    getParams() {
      var copy = {};
      var voices = Object.keys(this.params);
      for (var i = 0; i < voices.length; i++) {
        var v = voices[i];
        copy[v] = Object.assign({}, this.params[v]);
      }
      return copy;
    }

    trigger(trackId, time, velocity, trackGain) {
      var vel = velocity === undefined ? 1.0 : Number(velocity);
      var tGain = trackGain === undefined ? 1.0 : Number(trackGain);

      if (isNaN(vel) || isNaN(tGain) || tGain <= 0.0001 || vel <= 0) {
        return;
      }

      var voiceKey = normalizeVoiceId(trackId);
      if (!voiceKey) return;

      var t = this._safeTime(time);
      var safeVel = clamp(vel, 0, 1.5);
      var safeGain = clamp(tGain, 0, 2.0);

      switch (voiceKey) {
        case 'kick':
          this.triggerKick(t, safeVel, safeGain);
          break;
        case 'snare':
          this.triggerSnare(t, safeVel, safeGain);
          break;
        case 'closedHat':
          this.triggerClosedHat(t, safeVel, safeGain);
          break;
        case 'openHat':
          this.triggerOpenHat(t, safeVel, safeGain);
          break;
        case 'clap':
          this.triggerClap(t, safeVel, safeGain);
          break;
        case 'cowbell':
          this.triggerCowbell(t, safeVel, safeGain);
          break;
      }
    }

    /**
     * TR-808 Bass Drum (Kick)
     * Sine oscillator with rapid exponential pitch drop + fat low-end decay
     * + subtle 5ms transient speaker knock through warm tone lowpass.
     */
    triggerKick(time, velocity, trackGain) {
      var vel = velocity === undefined ? 1.0 : velocity;
      var tGain = trackGain === undefined ? 1.0 : trackGain;
      if (tGain <= 0.0001 || vel <= 0) return;

      var p = this.params.kick;
      var amp = vel * tGain * p.level;
      if (amp <= 0.0001) return;

      var ctx = this.ctx;
      var t = this._safeTime(time);
      var pitchStart = this._clampFreq(p.pitchStart);
      var pitchEnd = this._clampFreq(p.pitchEnd);
      var settleFreq = this._clampFreq(Math.max(20, pitchEnd * (38 / 45)));
      var pitchDecay = Math.max(0.005, p.pitchDecay);
      var decay = Math.max(0.05, p.decay);

      // Warm output lowpass controlled by tone (400 Hz -> 2400 Hz)
      var toneFilter = ctx.createBiquadFilter();
      toneFilter.type = 'lowpass';
      var toneCutoff = 400 * Math.pow(2400 / 400, clamp(p.tone, 0, 1));
      toneFilter.frequency.setValueAtTime(this._clampFreq(toneCutoff), t);
      toneFilter.Q.setValueAtTime(0.8, t);
      toneFilter.connect(this.destination);

      // 1. Primary sub body sine oscillator
      var bodyOsc = ctx.createOscillator();
      bodyOsc.type = 'sine';
      bodyOsc.frequency.setValueAtTime(pitchStart, t);
      bodyOsc.frequency.exponentialRampToValueAtTime(pitchEnd, t + pitchDecay);
      bodyOsc.frequency.exponentialRampToValueAtTime(settleFreq, t + pitchDecay + decay);

      var bodyGain = ctx.createGain();
      var bodyPeak = amp * 1.15;
      var bodyFloor = Math.min(0.0008, bodyPeak * 0.1);
      bodyGain.gain.setValueAtTime(0.0001, t);
      bodyGain.gain.linearRampToValueAtTime(bodyPeak, t + 0.0015);
      bodyGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, bodyFloor), t + 0.0015 + decay);
      bodyGain.gain.linearRampToValueAtTime(0, t + 0.0015 + decay + 0.015);

      bodyOsc.connect(bodyGain);
      bodyGain.connect(toneFilter);

      bodyOsc.start(t);
      bodyOsc.stop(t + decay + 0.03);

      // 2. Subtle 5ms transient knock (600 Hz -> 120 Hz sine pop)
      var clickOsc = ctx.createOscillator();
      clickOsc.type = 'sine';
      clickOsc.frequency.setValueAtTime(600, t);
      clickOsc.frequency.exponentialRampToValueAtTime(120, t + 0.005);

      var clickGain = ctx.createGain();
      var clickPeak = Math.max(0.0002, amp * 0.30);
      clickGain.gain.setValueAtTime(0.0001, t);
      clickGain.gain.linearRampToValueAtTime(clickPeak, t + 0.0006);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.0056);
      clickGain.gain.linearRampToValueAtTime(0, t + 0.008);

      clickOsc.connect(clickGain);
      clickGain.connect(toneFilter);

      clickOsc.start(t);
      clickOsc.stop(t + 0.012);
    }

    /**
     * TR-808 Snare Drum
     * Crisp HPF + peaking EQ white noise wires blended with dual-tuned shell body
     * (triangle fundamental dropping 210Hz -> tone -> 130Hz + secondary ~330Hz sine snap).
     */
    triggerSnare(time, velocity, trackGain) {
      var vel = velocity === undefined ? 1.0 : velocity;
      var tGain = trackGain === undefined ? 1.0 : trackGain;
      if (tGain <= 0.0001 || vel <= 0) return;

      var p = this.params.snare;
      var amp = vel * tGain * p.level;
      if (amp <= 0.0001) return;

      var ctx = this.ctx;
      var t = this._safeTime(time);
      var decay = Math.max(0.04, p.decay);
      var toneFreq = this._clampFreq(p.tone);

      // 1. Snare wire noise transient
      var noisePeak = amp * p.snappy * 0.72;
      if (noisePeak > 0.0002) {
        var noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = this.noiseBuffer;
        noiseSrc.loop = true;

        var hpf = ctx.createBiquadFilter();
        hpf.type = 'highpass';
        hpf.frequency.setValueAtTime(this._clampFreq(1800), t);
        hpf.Q.setValueAtTime(1.1, t);

        var presence = ctx.createBiquadFilter();
        presence.type = 'peaking';
        presence.frequency.setValueAtTime(this._clampFreq(4000), t);
        presence.Q.setValueAtTime(1.2, t);
        presence.gain.setValueAtTime(4.5, t);

        var noiseGain = ctx.createGain();
        var noiseFloor = Math.min(0.0008, noisePeak * 0.1);
        noiseGain.gain.setValueAtTime(0.0001, t);
        noiseGain.gain.linearRampToValueAtTime(noisePeak, t + 0.001);
        noiseGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, noiseFloor), t + 0.001 + decay);
        noiseGain.gain.linearRampToValueAtTime(0, t + 0.001 + decay + 0.015);

        noiseSrc.connect(hpf);
        hpf.connect(presence);
        presence.connect(noiseGain);
        noiseGain.connect(this.destination);

        noiseSrc.start(t, this._randomNoiseOffset());
        noiseSrc.stop(t + decay + 0.025);
      }

      // 2. Primary drum shell body (triangle wave: ~210Hz -> tone 185Hz -> ~130Hz)
      var bodyOsc = ctx.createOscillator();
      bodyOsc.type = 'triangle';
      bodyOsc.frequency.setValueAtTime(this._clampFreq(toneFreq * (210 / 185)), t);
      bodyOsc.frequency.exponentialRampToValueAtTime(toneFreq, t + 0.018);
      bodyOsc.frequency.exponentialRampToValueAtTime(this._clampFreq(toneFreq * (130 / 185)), t + 0.115);

      var bodyGain = ctx.createGain();
      var bodyPeak = amp * 0.62;
      var bodyFloor = Math.min(0.0008, bodyPeak * 0.1);
      bodyGain.gain.setValueAtTime(0.0001, t);
      bodyGain.gain.linearRampToValueAtTime(bodyPeak, t + 0.001);
      bodyGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, bodyFloor), t + 0.116);
      bodyGain.gain.linearRampToValueAtTime(0, t + 0.13);

      bodyOsc.connect(bodyGain);
      bodyGain.connect(this.destination);

      bodyOsc.start(t);
      bodyOsc.stop(t + 0.14);

      // 3. Secondary shell harmonic snap (sine ~330Hz, 65ms decay)
      var upperFreq = this._clampFreq(toneFreq * (330 / 185));
      var upperOsc = ctx.createOscillator();
      upperOsc.type = 'sine';
      upperOsc.frequency.setValueAtTime(this._clampFreq(upperFreq * 1.08), t);
      upperOsc.frequency.exponentialRampToValueAtTime(upperFreq, t + 0.015);
      upperOsc.frequency.exponentialRampToValueAtTime(this._clampFreq(upperFreq * 0.88), t + 0.065);

      var upperGain = ctx.createGain();
      var upperPeak = amp * 0.30;
      var upperFloor = Math.min(0.0008, upperPeak * 0.1);
      upperGain.gain.setValueAtTime(0.0001, t);
      upperGain.gain.linearRampToValueAtTime(upperPeak, t + 0.0008);
      upperGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, upperFloor), t + 0.066);
      upperGain.gain.linearRampToValueAtTime(0, t + 0.078);

      upperOsc.connect(upperGain);
      upperGain.connect(this.destination);

      upperOsc.start(t);
      upperOsc.stop(t + 0.085);
    }

    /**
     * Internal shared metallic Hi-Hat generator (used by Closed & Open Hi-Hats).
     * Blends high-pass/bandpass filtered noise with the iconic TR-808 6-square metallic cluster.
     */
    _spawnHiHatVoice(t, amp, decay, tone, outputNode, tailPadding) {
      var ctx = this.ctx;
      var toneRatio = clamp(tone, 3000, 16000) / 8500;
      var stopTime = t + decay + tailPadding;
      var stopNodes = [];

      // Shared amplitude envelope
      var envGain = ctx.createGain();
      var peak = amp * 0.95;
      var floor = Math.min(0.0008, peak * 0.1);
      envGain.gain.setValueAtTime(0.0001, t);
      envGain.gain.linearRampToValueAtTime(peak, t + 0.0015);
      envGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, floor), t + 0.0015 + decay);
      envGain.gain.linearRampToValueAtTime(0, t + 0.0015 + decay + 0.015);
      envGain.connect(outputNode);

      // Path A: Metallic high-pass + bandpass filtered white noise
      var noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.noiseBuffer;
      noiseSrc.loop = true;

      var noiseHpf = ctx.createBiquadFilter();
      noiseHpf.type = 'highpass';
      noiseHpf.frequency.setValueAtTime(this._clampFreq(7800 * toneRatio), t);
      noiseHpf.Q.setValueAtTime(0.8, t);

      var noiseBpf = ctx.createBiquadFilter();
      noiseBpf.type = 'bandpass';
      noiseBpf.frequency.setValueAtTime(this._clampFreq(10200 * toneRatio), t);
      noiseBpf.Q.setValueAtTime(0.9, t);

      var noiseMix = ctx.createGain();
      noiseMix.gain.setValueAtTime(0.38, t);

      noiseSrc.connect(noiseHpf);
      noiseHpf.connect(noiseBpf);
      noiseBpf.connect(noiseMix);
      noiseMix.connect(envGain);

      noiseSrc.start(t, this._randomNoiseOffset());
      noiseSrc.stop(stopTime);
      stopNodes.push(noiseSrc);

      // Path B: Classic TR-808 6-square-wave metallic cluster
      var metalSum = ctx.createGain();
      metalSum.gain.setValueAtTime(0.55, t);

      var metalHpf = ctx.createBiquadFilter();
      metalHpf.type = 'highpass';
      metalHpf.frequency.setValueAtTime(this._clampFreq(7200 * toneRatio), t);
      metalHpf.Q.setValueAtTime(1.0, t);

      var metalBpf = ctx.createBiquadFilter();
      metalBpf.type = 'bandpass';
      metalBpf.frequency.setValueAtTime(this._clampFreq(9800 * toneRatio), t);
      metalBpf.Q.setValueAtTime(1.5, t);

      metalSum.connect(metalHpf);
      metalHpf.connect(metalBpf);
      metalBpf.connect(envGain);

      for (var i = 0; i < METAL_OSC_FREQS.length; i++) {
        var osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(METAL_OSC_FREQS[i], t);
        osc.connect(metalSum);
        osc.start(t);
        osc.stop(stopTime);
        stopNodes.push(osc);
      }

      return stopNodes;
    }

    /**
     * TR-808 Closed Hi-Hat (CH)
     * Automatically chokes any active Open Hi-Hat at exact scheduled time.
     */
    triggerClosedHat(time, velocity, trackGain) {
      var vel = velocity === undefined ? 1.0 : velocity;
      var tGain = trackGain === undefined ? 1.0 : trackGain;
      if (tGain <= 0.0001 || vel <= 0) return;

      var p = this.params.closedHat;
      var amp = vel * tGain * p.level;
      if (amp <= 0.0001) return;

      var t = this._safeTime(time);

      // Naturally choke/truncate any ringing Open Hi-Hat at exact scheduled hit time
      this.chokeOpenHat(t);

      var decay = Math.max(0.015, p.decay);
      this._spawnHiHatVoice(t, amp, decay, p.tone, this.destination, 0.03);
    }

    /**
     * TR-808 Open Hi-Hat (OH)
     * Routed through a dedicated chokeGain so Closed Hi-Hat can smoothly cut it off.
     */
    triggerOpenHat(time, velocity, trackGain) {
      var vel = velocity === undefined ? 1.0 : velocity;
      var tGain = trackGain === undefined ? 1.0 : trackGain;
      if (tGain <= 0.0001 || vel <= 0) return;

      var p = this.params.openHat;
      var amp = vel * tGain * p.level;
      if (amp <= 0.0001) return;

      var t = this._safeTime(time);
      var now = this.ctx.currentTime;

      // Prune expired OH voices
      var pruned = [];
      for (var i = 0; i < this._activeOpenHats.length; i++) {
        if (this._activeOpenHats[i].endTime >= now - 0.1) {
          pruned.push(this._activeOpenHats[i]);
        }
      }
      this._activeOpenHats = pruned;

      var decay = Math.max(0.08, p.decay);
      var chokeGain = this.ctx.createGain();
      chokeGain.gain.value = 1.0;
      chokeGain.gain.setValueAtTime(1.0, t);
      chokeGain.connect(this.destination);

      var stopNodes = this._spawnHiHatVoice(t, amp, decay, p.tone, chokeGain, 0.05);

      this._activeOpenHats.push({
        chokeGain: chokeGain,
        stopNodes: stopNodes,
        startTime: t,
        endTime: t + decay + 0.05
      });
    }

    /**
     * Smoothly chokes all active Open Hi-Hat voices ringing across `time` (8ms click-free fade).
     */
    chokeOpenHat(time) {
      if (this._activeOpenHats.length === 0) return;

      var chokeTime = this._safeTime(time);
      var now = this.ctx.currentTime;
      var remaining = [];

      for (var i = 0; i < this._activeOpenHats.length; i++) {
        var entry = this._activeOpenHats[i];

        // Skip entries already finished before chokeTime
        if (entry.endTime <= chokeTime) {
          if (entry.endTime >= now - 0.1) {
            remaining.push(entry);
          }
          continue;
        }

        // Preserve any Open Hat scheduled strictly after chokeTime
        if (entry.startTime > chokeTime) {
          remaining.push(entry);
          continue;
        }

        // Choke active Open Hat with click-free 8ms exponential drop
        var g = entry.chokeGain.gain;
        try {
          g.cancelScheduledValues(chokeTime);
          if (chokeTime <= now + 0.001) {
            var currentVal = Math.max(0.0001, g.value);
            g.setValueAtTime(currentVal, chokeTime);
          } else {
            g.setValueAtTime(1.0, chokeTime);
          }
          g.exponentialRampToValueAtTime(0.0001, chokeTime + 0.008);
          g.linearRampToValueAtTime(0, chokeTime + 0.012);
        } catch (e) {
          // Safeguard against browser-specific AudioParam edge cases
        }

        for (var j = 0; j < entry.stopNodes.length; j++) {
          try {
            entry.stopNodes[j].stop(chokeTime + 0.015);
          } catch (e) {
            // Node may already be stopped
          }
        }
      }

      this._activeOpenHats = remaining;
    }

    /**
     * TR-808 Hand Clap (CP)
     * 4 millisecond-staggered bandpass + highpass white-noise bursts:
     * 3 rapid saw-like slap bursts + 4th peak into signature 808 room-clap tail.
     */
    triggerClap(time, velocity, trackGain) {
      var vel = velocity === undefined ? 1.0 : velocity;
      var tGain = trackGain === undefined ? 1.0 : trackGain;
      if (tGain <= 0.0001 || vel <= 0) return;

      var p = this.params.clap;
      var amp = vel * tGain * p.level;
      if (amp <= 0.0001) return;

      var ctx = this.ctx;
      var t = this._safeTime(time);
      var spread = Math.max(0.004, p.spread);
      var decay = Math.max(0.04, p.decay);

      var noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.noiseBuffer;
      noiseSrc.loop = true;

      var bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.setValueAtTime(this._clampFreq(p.tone), t);
      bpf.Q.setValueAtTime(2.2, t);

      var hpf = ctx.createBiquadFilter();
      hpf.type = 'highpass';
      hpf.frequency.setValueAtTime(this._clampFreq(550), t);
      hpf.Q.setValueAtTime(0.7, t);

      var envGain = ctx.createGain();
      var g = envGain.gain;

      // Makeup gain compensates for narrow Q=2.2 bandpass attenuation on white noise
      var peak = amp * 3.2;
      var attack = 0.0007;
      var burstDecay = Math.min(0.009, Math.max(0.0015, spread - attack - 0.0006));
      var burstScales = [0.88, 0.94, 1.0];

      // First 3 staggered micro-slap bursts
      for (var i = 0; i < 3; i++) {
        var bt = t + spread * i;
        var bPeak = Math.max(0.001, peak * burstScales[i]);
        g.setValueAtTime(0.0001, bt);
        g.linearRampToValueAtTime(bPeak, bt + attack);
        g.exponentialRampToValueAtTime(0.001, bt + attack + burstDecay);
      }

      // 4th burst: main impact + vintage room-clap tail
      var t3 = t + spread * 3;
      var tailPeak = Math.max(0.001, peak * 1.05);
      var kneeTime = Math.min(0.025, decay * 0.35);
      var kneeLevel = Math.max(0.001, tailPeak * 0.38);
      var tailFloor = Math.min(0.0008, kneeLevel * 0.1);

      g.setValueAtTime(0.0001, t3);
      g.linearRampToValueAtTime(tailPeak, t3 + 0.001);
      g.exponentialRampToValueAtTime(kneeLevel, t3 + 0.001 + kneeTime);
      g.exponentialRampToValueAtTime(Math.max(0.0001, tailFloor), t3 + 0.001 + decay);
      g.linearRampToValueAtTime(0, t3 + 0.001 + decay + 0.015);

      noiseSrc.connect(bpf);
      bpf.connect(hpf);
      hpf.connect(envGain);
      envGain.connect(this.destination);

      noiseSrc.start(t, this._randomNoiseOffset());
      noiseSrc.stop(t3 + decay + 0.03);
    }

    /**
     * TR-808 Cowbell (CB)
     * Dual square oscillators (540Hz + 800Hz) through resonant 720Hz BPF (Q=2.6)
     * with classic two-stage accent + body decay envelope.
     */
    triggerCowbell(time, velocity, trackGain) {
      var vel = velocity === undefined ? 1.0 : velocity;
      var tGain = trackGain === undefined ? 1.0 : trackGain;
      if (tGain <= 0.0001 || vel <= 0) return;

      var p = this.params.cowbell;
      var amp = vel * tGain * p.level;
      if (amp <= 0.0001) return;

      var ctx = this.ctx;
      var t = this._safeTime(time);
      var decay = Math.max(0.04, p.decay);
      var stopTime = t + decay + 0.03;

      var osc1 = ctx.createOscillator();
      osc1.type = 'square';
      osc1.frequency.setValueAtTime(540, t);

      var osc2 = ctx.createOscillator();
      osc2.type = 'square';
      osc2.frequency.setValueAtTime(800, t);

      var oscMix = ctx.createGain();
      oscMix.gain.setValueAtTime(0.45, t);

      var bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.setValueAtTime(this._clampFreq(720), t);
      bpf.Q.setValueAtTime(2.6, t);

      var envGain = ctx.createGain();
      var peak = Math.max(0.001, amp * 0.95);
      var accentTime = Math.min(0.020, decay * 0.3);
      var accentDropLevel = Math.max(0.001, peak * 0.34);
      var floor = Math.min(0.0008, accentDropLevel * 0.1);

      envGain.gain.setValueAtTime(0.0001, t);
      envGain.gain.linearRampToValueAtTime(peak, t + 0.001);
      envGain.gain.exponentialRampToValueAtTime(accentDropLevel, t + 0.001 + accentTime);
      envGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, floor), t + 0.001 + decay);
      envGain.gain.linearRampToValueAtTime(0, t + 0.001 + decay + 0.015);

      osc1.connect(oscMix);
      osc2.connect(oscMix);
      oscMix.connect(bpf);
      bpf.connect(envGain);
      envGain.connect(this.destination);

      osc1.start(t);
      osc2.start(t);
      osc1.stop(stopTime);
      osc2.stop(stopTime);
    }
  }

  TR808.createAudioBus = createAudioBus;
  TR808.DrumEngine = DrumEngine;
})(window.TR808 = window.TR808 || {});
