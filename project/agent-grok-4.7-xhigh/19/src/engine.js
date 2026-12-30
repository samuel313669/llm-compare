(function (global) {
  const TR808 = (global.TR808 = global.TR808 || {});

  TR808.createDrumEngine = function createDrumEngine(ctx) {
    const mixer = TR808.createMixer(ctx);
    const noise = TR808.createNoiseBuffer(ctx, 2);
    const synth = TR808.createSynth(ctx, mixer.tracks.bass.gain);
    let openHat = null;

    function triggerBass(midi, time, duration) {
      if (mixer.tracks.bass.mute) return null;
      const t = typeof time === 'number' ? time : ctx.currentTime;
      const note = typeof midi === 'number' ? midi : 36;
      const dur = typeof duration === 'number' ? duration : 0.18;
      synth.trigger(TR808.midiToFreq(note), t, dur, 1);
      return synth;
    }

    function trigger(voice, time, opts) {
      const t = typeof time === 'number' ? time : ctx.currentTime;
      const track = mixer.tracks[voice];
      if (!track) return null;

      if (voice === 'bass') {
        return triggerBass(opts && opts.midi, t, opts && opts.duration);
      }

      if (voice === 'ch') {
        if (openHat) {
          TR808.chokeVoice(openHat, t);
          openHat = null;
        }
        if (track.mute) return null;
        return TR808.playClosedHat(ctx, track.gain, t, noise, opts);
      }

      if (voice === 'oh') {
        if (track.mute) return null;
        openHat = TR808.playOpenHat(ctx, track.gain, t, noise, opts);
        return openHat;
      }

      if (track.mute) return null;

      if (voice === 'kick') return TR808.playKick(ctx, track.gain, t, opts);
      if (voice === 'snare') return TR808.playSnare(ctx, track.gain, t, noise, opts);
      if (voice === 'clap') return TR808.playClap(ctx, track.gain, t, noise, opts);
      return null;
    }

    return {
      ctx: ctx,
      mixer: mixer,
      noise: noise,
      synth: synth,
      trigger: trigger,
      triggerBass: triggerBass,
      getOpenHat: function () { return openHat; },
    };
  };

  TR808.createEngine = TR808.createDrumEngine;

  TR808.renderVoiceOffline = async function renderVoiceOffline(voice, duration, opts) {
    const sampleRate = 44100;
    const seconds = duration || 0.6;
    const ctx = new OfflineAudioContext(1, Math.ceil(seconds * sampleRate), sampleRate);
    const engine = TR808.createDrumEngine(ctx);
    engine.trigger(voice, 0, opts || {});
    const buffer = await ctx.startRendering();
    return Array.from(buffer.getChannelData(0));
  };

  TR808.renderHatChokeOffline = async function renderHatChokeOffline() {
    const sampleRate = 44100;
    const seconds = 0.55;
    const openOnlyCtx = new OfflineAudioContext(1, Math.ceil(seconds * sampleRate), sampleRate);
    const openEngine = TR808.createDrumEngine(openOnlyCtx);
    openEngine.trigger('oh', 0);
    const openOnly = await openOnlyCtx.startRendering();

    const chokeCtx = new OfflineAudioContext(1, Math.ceil(seconds * sampleRate), sampleRate);
    const chokeEngine = TR808.createDrumEngine(chokeCtx);
    chokeEngine.trigger('oh', 0);
    chokeEngine.trigger('ch', 0.09);
    const choked = await chokeCtx.startRendering();

    return {
      sampleRate: sampleRate,
      openOnly: Array.from(openOnly.getChannelData(0)),
      choked: Array.from(choked.getChannelData(0)),
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
