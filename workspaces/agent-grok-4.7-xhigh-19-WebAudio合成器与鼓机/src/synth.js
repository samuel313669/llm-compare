(function (global) {
  const TR808 = (global.TR808 = global.TR808 || {});

  const WAVEFORMS = { sawtooth: true, square: true, triangle: true };
  const MIN_ENV = 0.001;
  const SILENCE = 0.0001;

  TR808.defaultSynthParams = {
    waveform: 'sawtooth',
    cutoff: 900,
    resonance: 8,
    attack: 0.01,
    decay: 0.18,
    sustain: 0.42,
    release: 0.14,
  };

  function clamp(value, min, max) {
    if (typeof TR808.clamp === 'function') return TR808.clamp(value, min, max);
    return Math.min(max, Math.max(min, value));
  }

  function copyParams(src) {
    return {
      waveform: src.waveform,
      cutoff: src.cutoff,
      resonance: src.resonance,
      attack: src.attack,
      decay: src.decay,
      sustain: src.sustain,
      release: src.release,
    };
  }

  function sanitizeInto(target, partial) {
    if (!partial) return target;
    if (WAVEFORMS[partial.waveform]) target.waveform = partial.waveform;
    if (typeof partial.cutoff === 'number' && isFinite(partial.cutoff)) {
      target.cutoff = clamp(partial.cutoff, 80, 8000);
    }
    if (typeof partial.resonance === 'number' && isFinite(partial.resonance)) {
      target.resonance = clamp(partial.resonance, 0.5, 18);
    }
    if (typeof partial.attack === 'number' && isFinite(partial.attack)) {
      target.attack = Math.max(partial.attack, MIN_ENV);
    }
    if (typeof partial.decay === 'number' && isFinite(partial.decay)) {
      target.decay = Math.max(partial.decay, MIN_ENV);
    }
    if (typeof partial.sustain === 'number' && isFinite(partial.sustain)) {
      target.sustain = clamp(partial.sustain, 0, 1);
    }
    if (typeof partial.release === 'number' && isFinite(partial.release)) {
      target.release = Math.max(partial.release, MIN_ENV);
    }
    return target;
  }

  function readVoiceParams(params) {
    const waveform = WAVEFORMS[params.waveform] ? params.waveform : 'sawtooth';
    return {
      waveform: waveform,
      cutoff: clamp(params.cutoff, 80, 8000),
      resonance: clamp(params.resonance, 0.5, 18),
      attack: Math.max(params.attack, MIN_ENV),
      decay: Math.max(params.decay, MIN_ENV),
      sustain: clamp(params.sustain, 0, 1),
      release: Math.max(params.release, MIN_ENV),
    };
  }

  function envelopeAt(voice, time) {
    const elapsed = time - voice.startTime;
    const peak = voice.peak;
    const sustainLevel = voice.sustainLevel;
    if (elapsed <= 0) return SILENCE;
    if (elapsed < voice.attack) {
      return SILENCE + (peak - SILENCE) * (elapsed / voice.attack);
    }
    if (elapsed < voice.attack + voice.decay) {
      const x = (elapsed - voice.attack) / voice.decay;
      return peak + (sustainLevel - peak) * x;
    }
    return sustainLevel;
  }

  function filterOpenHz(cutoff, resonance) {
    const lift = Math.min(cutoff * 0.22, 420) + resonance * 6;
    return clamp(cutoff + lift, 80, 8000);
  }

  TR808.midiToFreq = function midiToFreq(midi) {
    return 440 * Math.pow(2, (Number(midi) - 69) / 12);
  };

  TR808.createSynth = function createSynth(ctx, dest) {
    const output = dest || ctx.destination;
    const params = copyParams(TR808.defaultSynthParams);
    const voices = [];
    const held = Object.create(null);

    function prune(now) {
      for (let i = voices.length - 1; i >= 0; i -= 1) {
        const voice = voices[i];
        if (voice.stopTime != null && voice.stopTime <= now) {
          voices.splice(i, 1);
        }
      }
    }

    function applyLiveParams() {
      const live = readVoiceParams(params);
      voices.forEach(function (voice) {
        if (voice.released) return;
        try {
          voice.osc.type = live.waveform;
        } catch (err) { /* type may be immutable after stop */ }
        voice.filter.Q.setValueAtTime(live.resonance, ctx.currentTime);
        voice.filter.frequency.setValueAtTime(live.cutoff, ctx.currentTime);
      });
    }

    function releaseVoice(voice, time) {
      if (!voice || voice.released) return;
      const t = Math.max(time, voice.startTime);
      const release = Math.max(voice.release, MIN_ENV);
      const current = Math.max(envelopeAt(voice, t), SILENCE);
      const gain = voice.amp.gain;

      try {
        gain.cancelScheduledValues(t);
        gain.setValueAtTime(current, t);
        gain.linearRampToValueAtTime(SILENCE, t + release);
      } catch (err) {
        gain.setValueAtTime(SILENCE, t);
      }

      const stopAt = t + release + 0.05;
      try {
        voice.osc.stop(stopAt);
      } catch (err) { /* already stopped */ }

      voice.released = true;
      voice.stopTime = stopAt;
      if (held[voice.key] === voice) delete held[voice.key];
    }

    function noteOn(freq, time, velocity) {
      const t = typeof time === 'number' ? time : ctx.currentTime;
      const frequency = Math.max(Number(freq) || 0, 1);
      const vel = typeof velocity === 'number' ? clamp(velocity, 0, 1.5) : 1;
      const live = readVoiceParams(params);
      const key = String(frequency);

      if (held[key]) releaseVoice(held[key], t);

      const osc = ctx.createOscillator();
      osc.type = live.waveform;
      osc.frequency.setValueAtTime(frequency, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(live.resonance, t);
      const openHz = filterOpenHz(live.cutoff, live.resonance);
      filter.frequency.setValueAtTime(openHz, t);
      filter.frequency.linearRampToValueAtTime(live.cutoff, t + live.attack + live.decay);

      const amp = ctx.createGain();
      const peak = Math.max(vel * 0.72, SILENCE);
      const sustainLevel = Math.max(live.sustain * peak, SILENCE);
      amp.gain.setValueAtTime(SILENCE, t);
      amp.gain.linearRampToValueAtTime(peak, t + live.attack);
      amp.gain.linearRampToValueAtTime(sustainLevel, t + live.attack + live.decay);

      osc.connect(filter);
      filter.connect(amp);
      amp.connect(output);

      osc.start(t);

      const voice = {
        key: key,
        freq: frequency,
        osc: osc,
        filter: filter,
        amp: amp,
        startTime: t,
        attack: live.attack,
        decay: live.decay,
        release: live.release,
        cutoff: live.cutoff,
        peak: peak,
        sustainLevel: sustainLevel,
        released: false,
        stopTime: null,
      };

      voices.push(voice);
      held[key] = voice;
      return voice;
    }

    function noteOff(freq, time) {
      const t = typeof time === 'number' ? time : ctx.currentTime;
      const key = String(Math.max(Number(freq) || 0, 1));
      const voice = held[key];
      if (voice) releaseVoice(voice, t);
    }

    function trigger(freq, time, duration, velocity) {
      const t = typeof time === 'number' ? time : ctx.currentTime;
      const dur = Math.max(typeof duration === 'number' ? duration : 0.2, MIN_ENV);
      noteOn(freq, t, velocity);
      noteOff(freq, t + dur);
    }

    function allNotesOff(time) {
      const t = typeof time === 'number' ? time : ctx.currentTime;
      Object.keys(held).forEach(function (key) {
        releaseVoice(held[key], t);
      });
    }

    function activeCount() {
      prune(ctx.currentTime);
      return voices.length;
    }

    function setParams(partial) {
      sanitizeInto(params, partial);
      applyLiveParams();
      return params;
    }

    return {
      params: params,
      setParams: setParams,
      noteOn: noteOn,
      noteOff: noteOff,
      trigger: trigger,
      allNotesOff: allNotesOff,
      activeCount: activeCount,
    };
  };

  TR808.renderSynthOffline = async function renderSynthOffline(opts) {
    const options = opts || {};
    const duration = options.duration || 0.5;
    const sampleRate = 44100;
    const ctx = new OfflineAudioContext(1, Math.ceil(duration * sampleRate), sampleRate);
    const dest = ctx.createGain();
    dest.connect(ctx.destination);

    const synth = TR808.createSynth(ctx, dest);
    synth.setParams(options);

    const note = typeof options.note === 'number' ? options.note : 48;
    const freq = TR808.midiToFreq(note);
    const gate = options.gate || duration * 0.55;
    synth.trigger(freq, 0, gate, 1);

    const buffer = await ctx.startRendering();
    return Array.from(buffer.getChannelData(0));
  };
})(typeof window !== 'undefined' ? window : globalThis);
