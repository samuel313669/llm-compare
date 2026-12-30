(function (global) {
  const TR808 = (global.TR808 = global.TR808 || {});
  const HAT_METAL_FREQS = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];

  function velocityOf(opts) {
    const v = opts && typeof opts.velocity === 'number' ? opts.velocity : 1;
    return TR808.clamp(v, 0.05, 1.4);
  }

  TR808.playKick = function playKick(ctx, dest, time, opts) {
    const vel = velocityOf(opts);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(45, time + 0.072);

    const body = ctx.createGain();
    TR808.expEnv(body.gain, time, 1.15 * vel, 0.004, 0.46);

    const click = ctx.createOscillator();
    click.type = 'triangle';
    click.frequency.setValueAtTime(190, time);
    click.frequency.exponentialRampToValueAtTime(55, time + 0.018);

    const clickGain = ctx.createGain();
    TR808.expEnv(clickGain.gain, time, 0.28 * vel, 0.001, 0.028);

    osc.connect(body);
    click.connect(clickGain);
    body.connect(dest);
    clickGain.connect(dest);

    osc.start(time);
    click.start(time);
    osc.stop(time + 0.5);
    click.stop(time + 0.04);

    return { gain: body, stop: function (t) { osc.stop(t); } };
  };

  TR808.playSnare = function playSnare(ctx, dest, time, noiseBuffer, opts) {
    const vel = velocityOf(opts);

    const noise = TR808.makeNoiseSource(ctx, noiseBuffer, time, 0.22);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1400, time);
    hp.Q.value = 0.7;

    const noiseGain = ctx.createGain();
    TR808.expEnv(noiseGain.gain, time, 0.72 * vel, 0.001, 0.16);

    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(196, time);
    body.frequency.exponentialRampToValueAtTime(148, time + 0.09);

    const bodyGain = ctx.createGain();
    TR808.expEnv(bodyGain.gain, time, 0.42 * vel, 0.002, 0.11);

    noise.connect(hp);
    hp.connect(noiseGain);
    noiseGain.connect(dest);
    body.connect(bodyGain);
    bodyGain.connect(dest);

    body.start(time);
    body.stop(time + 0.16);

    return { gain: noiseGain, stop: function (t) { body.stop(t); } };
  };

  function playHatVoice(ctx, dest, time, noiseBuffer, decay, vel) {
    const metal = ctx.createGain();
    metal.gain.value = 0.28 * vel;

    const oscillators = HAT_METAL_FREQS.map(function (freq) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, time);
      osc.connect(metal);
      osc.start(time);
      osc.stop(time + decay + 0.05);
      return osc;
    });

    const metalBp = ctx.createBiquadFilter();
    metalBp.type = 'bandpass';
    metalBp.frequency.setValueAtTime(9200, time);
    metalBp.Q.value = 0.85;

    const metalHp = ctx.createBiquadFilter();
    metalHp.type = 'highpass';
    metalHp.frequency.setValueAtTime(6200, time);
    metalHp.Q.value = 0.7;

    const noise = TR808.makeNoiseSource(ctx, noiseBuffer, time, decay + 0.04);
    const noiseHp = ctx.createBiquadFilter();
    noiseHp.type = 'highpass';
    noiseHp.frequency.setValueAtTime(6800, time);
    noiseHp.Q.value = 0.75;

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.9 * vel;

    const env = ctx.createGain();
    TR808.expEnv(env.gain, time, 1.05 * vel, 0.001, decay);

    metal.connect(metalBp);
    metalBp.connect(metalHp);
    metalHp.connect(env);
    noise.connect(noiseHp);
    noiseHp.connect(noiseGain);
    noiseGain.connect(env);
    env.connect(dest);

    return {
      gain: env,
      stop: function (t) {
        oscillators.forEach(function (osc) {
          try { osc.stop(t); } catch (err) { /* already stopped */ }
        });
        try { noise.stop(t); } catch (err) { /* already stopped */ }
      },
    };
  }

  TR808.playClosedHat = function playClosedHat(ctx, dest, time, noiseBuffer, opts) {
    return playHatVoice(ctx, dest, time, noiseBuffer, 0.055, velocityOf(opts));
  };

  TR808.playOpenHat = function playOpenHat(ctx, dest, time, noiseBuffer, opts) {
    return playHatVoice(ctx, dest, time, noiseBuffer, 0.52, velocityOf(opts));
  };

  TR808.playClap = function playClap(ctx, dest, time, noiseBuffer, opts) {
    const vel = velocityOf(opts);
    const master = ctx.createGain();
    master.gain.value = 1;
    master.connect(dest);

    const bursts = [0, 0.012, 0.024, 0.037];
    bursts.forEach(function (offset, index) {
      const t = time + offset;
      const noise = TR808.makeNoiseSource(ctx, noiseBuffer, t, 0.04);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1100, t);
      bp.Q.value = 1.45;
      const gain = ctx.createGain();
      const peak = (index === bursts.length - 1 ? 0.7 : 0.98) * vel;
      TR808.expEnv(gain.gain, t, peak, 0.001, 0.011);
      noise.connect(bp);
      bp.connect(gain);
      gain.connect(master);
    });

    const tailNoise = TR808.makeNoiseSource(ctx, noiseBuffer, time + 0.037, 0.24);
    const tailBp = ctx.createBiquadFilter();
    tailBp.type = 'bandpass';
    tailBp.frequency.setValueAtTime(980, time + 0.037);
    tailBp.Q.value = 0.95;
    const tailGain = ctx.createGain();
    TR808.expEnv(tailGain.gain, time + 0.037, 0.55 * vel, 0.002, 0.2);
    tailNoise.connect(tailBp);
    tailBp.connect(tailGain);
    tailGain.connect(master);

    return { gain: master, stop: function () {} };
  };
})(typeof window !== 'undefined' ? window : globalThis);
