(function (global) {
  const TR808 = (global.TR808 = global.TR808 || {});

  TR808.TRACKS = ['kick', 'snare', 'ch', 'oh', 'clap', 'bass'];
  TR808.DRUM_VOICES = ['kick', 'snare', 'ch', 'oh', 'clap'];

  TR808.clamp = function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  };

  TR808.createNoiseBuffer = function createNoiseBuffer(ctx, seconds) {
    const length = Math.max(1, Math.floor(ctx.sampleRate * (seconds || 2)));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  };

  TR808.makeNoiseSource = function makeNoiseSource(ctx, buffer, time, duration) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.start(time);
    src.stop(time + duration + 0.02);
    return src;
  };

  TR808.expEnv = function expEnv(param, time, peak, attack, decay) {
    const amp = Math.max(peak, 0.0001);
    const a = Math.max(attack, 0.001);
    const d = Math.max(decay, 0.01);
    param.cancelScheduledValues(time);
    param.setValueAtTime(0.0001, time);
    param.exponentialRampToValueAtTime(amp, time + a);
    param.exponentialRampToValueAtTime(0.0001, time + a + d);
  };

  TR808.chokeVoice = function chokeVoice(voice, time) {
    if (!voice || !voice.gain) return;
    const param = voice.gain.gain;
    const now = Math.max(time, 0);
    try {
      param.cancelScheduledValues(now);
      const current = Math.max(param.value, 0.0001);
      param.setValueAtTime(current, now);
      param.exponentialRampToValueAtTime(0.0001, now + 0.018);
    } catch (err) {
      param.setValueAtTime(0.0001, now);
    }
    if (typeof voice.stop === 'function') {
      voice.stop(now + 0.03);
    }
  };

  TR808.createMixer = function createMixer(ctx) {
    const master = ctx.createGain();
    master.gain.value = 0.86;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 16;
    compressor.ratio.value = 3.6;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.14;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.7;
    analyser.minDecibels = -90;
    analyser.maxDecibels = -10;

    const tracks = {};
    TR808.TRACKS.forEach(function (id) {
      const gain = ctx.createGain();
      gain.gain.value = 0.9;
      gain.connect(master);
      tracks[id] = { id: id, gain: gain, mute: false, volume: 0.9 };
    });

    master.connect(compressor);
    compressor.connect(analyser);
    analyser.connect(ctx.destination);

    return {
      master: master,
      compressor: compressor,
      analyser: analyser,
      tracks: tracks,
      setTrackVolume: function (id, volume) {
        const track = tracks[id];
        if (!track) return;
        track.volume = TR808.clamp(volume, 0, 1);
        track.gain.gain.setTargetAtTime(track.mute ? 0 : track.volume, ctx.currentTime, 0.01);
      },
      setTrackMute: function (id, mute) {
        const track = tracks[id];
        if (!track) return;
        track.mute = Boolean(mute);
        track.gain.gain.setTargetAtTime(track.mute ? 0 : track.volume, ctx.currentTime, 0.01);
      },
      setMasterVolume: function (volume) {
        master.gain.setTargetAtTime(TR808.clamp(volume, 0, 1), ctx.currentTime, 0.015);
      },
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
