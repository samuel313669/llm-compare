(function (root) {
  'use strict';

  var SAMPLE_RATE = 44100;
  var SILENCE = 0.0001;

  var defs = [
    { id: 'house', name: 'House Deep', bpm: 124, bars: 8 },
    { id: 'techno', name: 'Techno Iron', bpm: 132, bars: 8 },
    { id: 'dnb', name: 'DnB Break', bpm: 172, bars: 8 },
    { id: 'hiphop', name: 'Hip-Hop Gold', bpm: 92, bars: 8 }
  ];

  function makeNoiseBuffer(ctx, seconds) {
    var length = Math.max(1, Math.floor(ctx.sampleRate * Math.max(0.01, seconds)));
    var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    var i;
    for (i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function makePinkNoiseBuffer(ctx, seconds) {
    var length = Math.max(1, Math.floor(ctx.sampleRate * Math.max(0.01, seconds)));
    var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    var b0 = 0;
    var b1 = 0;
    var b2 = 0;
    var b3 = 0;
    var b4 = 0;
    var b5 = 0;
    var b6 = 0;
    var i;
    var white;
    var pink;
    for (i = 0; i < length; i++) {
      white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      data[i] = pink * 0.11;
    }
    return buffer;
  }

  function mtof(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function findDef(id) {
    var i;
    for (i = 0; i < defs.length; i++) {
      if (defs[i].id === id) return defs[i];
    }
    return null;
  }

  function loopDuration(def) {
    return def.bars * 4 * 60 / def.bpm;
  }

  function makeSoftClipCurve(drive) {
    var n = 2048;
    var curve = new Float32Array(n);
    var i;
    var x;
    var k = Math.max(0.2, drive);
    for (i = 0; i < n; i++) {
      x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * k);
    }
    return curve;
  }

  function envAR(gain, t, attack, peak, release) {
    var a = Math.max(0.001, attack);
    var r = Math.max(0.008, release);
    var p = Math.max(SILENCE, peak);
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(SILENCE, t);
    gain.gain.exponentialRampToValueAtTime(p, t + a);
    gain.gain.exponentialRampToValueAtTime(SILENCE, t + a + r);
  }

  function envADSR(gain, t, attack, decay, sustain, release, peak, hold) {
    var a = Math.max(0.001, attack);
    var d = Math.max(0.004, decay);
    var h = Math.max(0, hold || 0);
    var r = Math.max(0.01, release);
    var p = Math.max(SILENCE, peak);
    var s = Math.max(SILENCE, p * clamp(sustain, 0.001, 1));
    var tA = t + a;
    var tD = tA + d;
    var tH = tD + h;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(SILENCE, t);
    gain.gain.exponentialRampToValueAtTime(p, tA);
    gain.gain.exponentialRampToValueAtTime(s, tD);
    if (h > 0) gain.gain.setValueAtTime(s, tH);
    gain.gain.exponentialRampToValueAtTime(SILENCE, tH + r);
    return tH + r;
  }

  function connectPan(ctx, node, dest, pan) {
    if (typeof ctx.createStereoPanner === 'function') {
      var panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan || 0, -1, 1);
      node.connect(panner);
      panner.connect(dest);
      return panner;
    }
    node.connect(dest);
    return node;
  }

  function startStop(node, t, dur) {
    node.start(t);
    node.stop(t + Math.max(0.02, dur) + 0.03);
  }

  function noiseVoice(ctx, noiseBuf, dest, t, dur, spec) {
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    var filter = ctx.createBiquadFilter();
    filter.type = spec.type || 'bandpass';
    filter.frequency.setValueAtTime(spec.freq || 4000, t);
    if (spec.freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, spec.freqEnd), t + dur);
    }
    filter.Q.value = spec.q == null ? 0.8 : spec.q;
    var hp = null;
    if (spec.hp) {
      hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = spec.hp;
      hp.Q.value = 0.7;
    }
    var gain = ctx.createGain();
    envAR(gain, t, spec.attack || 0.002, spec.gain || 0.2, spec.release || dur);
    src.connect(filter);
    if (hp) {
      filter.connect(hp);
      hp.connect(gain);
    } else {
      filter.connect(gain);
    }
    connectPan(ctx, gain, dest, spec.pan || 0);
    var offset = spec.offset == null ? Math.random() * Math.max(0.05, noiseBuf.duration - 0.05) : spec.offset;
    src.start(t, offset);
    src.stop(t + dur + 0.04);
  }

  function playKick(ctx, dest, noiseBuf, t, spec) {
    var startHz = spec.startHz;
    var endHz = spec.endHz;
    var pitchTime = spec.pitchTime;
    var decay = spec.decay;
    var peak = spec.gain;
    var drive = spec.drive || 1.4;

    var body = ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime(startHz, t);
    body.frequency.exponentialRampToValueAtTime(endHz, t + pitchTime);

    var sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(endHz * 0.5, t);
    sub.frequency.exponentialRampToValueAtTime(Math.max(28, endHz * 0.48), t + pitchTime * 1.4);

    var click = ctx.createOscillator();
    click.type = 'triangle';
    click.frequency.setValueAtTime(spec.clickHz || 1800, t);
    click.frequency.exponentialRampToValueAtTime(420, t + 0.018);

    var bodyGain = ctx.createGain();
    envAR(bodyGain, t, 0.002, peak, decay);
    var subGain = ctx.createGain();
    envAR(subGain, t, 0.004, peak * (spec.sub || 0.55), decay * 1.15);
    var clickGain = ctx.createGain();
    envAR(clickGain, t, 0.001, peak * (spec.click || 0.22), 0.028);

    var shaper = ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve(drive);
    shaper.oversample = '2x';

    var mix = ctx.createGain();
    mix.gain.value = 1;

    body.connect(bodyGain);
    sub.connect(subGain);
    click.connect(clickGain);
    bodyGain.connect(mix);
    subGain.connect(mix);
    clickGain.connect(mix);
    mix.connect(shaper);
    shaper.connect(dest);

    startStop(body, t, decay + 0.04);
    startStop(sub, t, decay * 1.2 + 0.04);
    startStop(click, t, 0.04);

    noiseVoice(ctx, noiseBuf, dest, t, 0.03, {
      type: 'highpass',
      freq: spec.noiseHp || 2500,
      q: 0.6,
      gain: peak * (spec.noise || 0.12),
      attack: 0.001,
      release: 0.022,
      pan: 0
    });
  }

  function playSnare(ctx, dest, noiseBuf, t, spec) {
    var tone = ctx.createOscillator();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(spec.toneHz || 196, t);
    tone.frequency.exponentialRampToValueAtTime((spec.toneHz || 196) * 0.72, t + 0.08);
    var tone2 = ctx.createOscillator();
    tone2.type = 'sine';
    tone2.frequency.setValueAtTime((spec.toneHz || 196) * 1.48, t);

    var toneGain = ctx.createGain();
    envAR(toneGain, t, 0.002, spec.gain * 0.42, spec.decay * 0.55);
    var tone2Gain = ctx.createGain();
    envAR(tone2Gain, t, 0.001, spec.gain * 0.18, spec.decay * 0.28);

    tone.connect(toneGain);
    tone2.connect(tone2Gain);
    connectPan(ctx, toneGain, dest, spec.pan || 0);
    connectPan(ctx, tone2Gain, dest, spec.pan || 0);
    startStop(tone, t, spec.decay);
    startStop(tone2, t, spec.decay * 0.4);

    noiseVoice(ctx, noiseBuf, dest, t, spec.decay, {
      type: 'bandpass',
      freq: spec.noiseHz || 1800,
      q: 0.9,
      hp: 400,
      gain: spec.gain * 0.85,
      attack: 0.001,
      release: spec.decay,
      pan: spec.pan || 0
    });
    noiseVoice(ctx, noiseBuf, dest, t, spec.decay * 0.45, {
      type: 'highpass',
      freq: spec.snapHz || 6500,
      q: 0.7,
      gain: spec.gain * 0.38,
      attack: 0.001,
      release: spec.decay * 0.4,
      pan: (spec.pan || 0) + 0.08
    });
  }

  function playClap(ctx, dest, noiseBuf, t, spec) {
    var offsets = spec.offsets || [0, 0.012, 0.023, 0.036];
    var i;
    for (i = 0; i < offsets.length; i++) {
      noiseVoice(ctx, noiseBuf, dest, t + offsets[i], spec.decay, {
        type: 'bandpass',
        freq: spec.freq || 1400,
        q: 1.1,
        hp: 700,
        gain: spec.gain * (i === offsets.length - 1 ? 1 : 0.55),
        attack: 0.001,
        release: spec.decay * (i === offsets.length - 1 ? 1 : 0.45),
        pan: (spec.pan || 0) + (i - 1.5) * 0.06
      });
    }
    noiseVoice(ctx, noiseBuf, dest, t, spec.decay * 1.15, {
      type: 'highpass',
      freq: 5200,
      q: 0.6,
      gain: spec.gain * 0.22,
      attack: 0.002,
      release: spec.decay,
      pan: spec.pan || 0
    });
  }

  function playHat(ctx, dest, noiseBuf, t, spec) {
    var dur = spec.open ? spec.decay || 0.18 : spec.decay || 0.045;
    noiseVoice(ctx, noiseBuf, dest, t, dur, {
      type: 'highpass',
      freq: spec.freq || 7800,
      q: 0.7,
      gain: spec.gain,
      attack: 0.001,
      release: dur,
      pan: spec.pan || 0
    });
    noiseVoice(ctx, noiseBuf, dest, t, dur * 0.7, {
      type: 'bandpass',
      freq: spec.metalHz || 10500,
      q: 2.4,
      gain: spec.gain * 0.35,
      attack: 0.001,
      release: dur * 0.65,
      pan: (spec.pan || 0) * 0.6
    });
  }

  function playRim(ctx, dest, noiseBuf, t, spec) {
    var osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(spec.freq || 820, t);
    osc.frequency.exponentialRampToValueAtTime((spec.freq || 820) * 0.6, t + 0.03);
    var g = ctx.createGain();
    envAR(g, t, 0.001, spec.gain, 0.035);
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 2.2;
    osc.connect(bp);
    bp.connect(g);
    connectPan(ctx, g, dest, spec.pan || 0.2);
    startStop(osc, t, 0.05);
    noiseVoice(ctx, noiseBuf, dest, t, 0.04, {
      type: 'highpass',
      freq: 4000,
      q: 0.8,
      gain: spec.gain * 0.5,
      attack: 0.001,
      release: 0.03,
      pan: spec.pan || 0.2
    });
  }

  function playMetal(ctx, dest, t, spec) {
    var ratios = spec.ratios || [1, 1.41, 1.78, 2.31];
    var i;
    var osc;
    var g;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = spec.freq || 2400;
    bp.Q.value = spec.q || 3.5;
    var mix = ctx.createGain();
    envAR(mix, t, 0.001, spec.gain, spec.decay || 0.09);
    bp.connect(mix);
    connectPan(ctx, mix, dest, spec.pan || -0.25);
    for (i = 0; i < ratios.length; i++) {
      osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'square' : 'sawtooth';
      osc.frequency.value = (spec.freq || 2400) * ratios[i] * 0.35;
      g = ctx.createGain();
      g.gain.value = 0.22 / ratios.length;
      osc.connect(g);
      g.connect(bp);
      startStop(osc, t, (spec.decay || 0.09) + 0.02);
    }
  }

  function playShaker(ctx, dest, noiseBuf, t, spec) {
    noiseVoice(ctx, noiseBuf, dest, t, spec.decay || 0.06, {
      type: 'bandpass',
      freq: spec.freq || 6500,
      q: 1.4,
      hp: 3500,
      gain: spec.gain,
      attack: 0.004,
      release: spec.decay || 0.055,
      pan: spec.pan || 0.35
    });
  }

  function playBass(ctx, dest, t, spec) {
    var freq = spec.freq;
    var dur = spec.dur;
    var oscA = ctx.createOscillator();
    oscA.type = spec.typeA || 'sawtooth';
    oscA.frequency.setValueAtTime(freq, t);
    if (spec.slideTo) {
      oscA.frequency.exponentialRampToValueAtTime(spec.slideTo, t + Math.min(0.08, dur * 0.4));
    }
    var oscB = ctx.createOscillator();
    oscB.type = spec.typeB || 'square';
    oscB.frequency.setValueAtTime(freq, t);
    oscB.detune.value = spec.detune || 0;
    if (spec.slideTo) {
      oscB.frequency.exponentialRampToValueAtTime(spec.slideTo, t + Math.min(0.08, dur * 0.4));
    }
    var sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, t);
    if (spec.slideTo) {
      sub.frequency.exponentialRampToValueAtTime(spec.slideTo, t + Math.min(0.08, dur * 0.4));
    }

    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = spec.q || 4.5;
    var openHz = spec.openHz || 900;
    var closeHz = spec.closeHz || 180;
    filter.frequency.setValueAtTime(openHz, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, closeHz), t + (spec.filterDecay || Math.min(0.22, dur * 0.7)));

    var gA = ctx.createGain();
    gA.gain.value = spec.sawGain == null ? 0.55 : spec.sawGain;
    var gB = ctx.createGain();
    gB.gain.value = spec.sqGain == null ? 0.28 : spec.sqGain;
    var gS = ctx.createGain();
    gS.gain.value = spec.subGain == null ? 0.7 : spec.subGain;

    var amp = ctx.createGain();
    envADSR(amp, t, spec.attack || 0.008, spec.decay || 0.12, spec.sustain == null ? 0.55 : spec.sustain, spec.release || 0.08, spec.gain, Math.max(0, dur - 0.16));

    var shaper = ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve(spec.drive || 1.2);
    shaper.oversample = '2x';

    oscA.connect(gA);
    oscB.connect(gB);
    sub.connect(gS);
    gA.connect(filter);
    gB.connect(filter);
    gS.connect(amp);
    filter.connect(shaper);
    shaper.connect(amp);
    connectPan(ctx, amp, dest, spec.pan || 0);

    startStop(oscA, t, dur + 0.05);
    startStop(oscB, t, dur + 0.05);
    startStop(sub, t, dur + 0.05);
  }

  function playReese(ctx, dest, t, spec) {
    var freq = spec.freq;
    var dur = spec.dur;
    var osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = freq;
    osc1.detune.value = spec.detuneA == null ? -16 : spec.detuneA;
    var osc2 = ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.value = freq;
    osc2.detune.value = spec.detuneB == null ? 19 : spec.detuneB;
    var osc3 = ctx.createOscillator();
    osc3.type = 'sawtooth';
    osc3.frequency.value = freq * 0.5;
    osc3.detune.value = 7;
    var sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = freq * 0.5;

    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = spec.q || 6.5;
    filter.frequency.setValueAtTime(spec.openHz || 720, t);
    filter.frequency.exponentialRampToValueAtTime(spec.closeHz || 280, t + dur * 0.85);

    var lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = spec.lfoHz || 0.35;
    var lfoGain = ctx.createGain();
    lfoGain.gain.value = spec.lfoDepth || 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    var mix = ctx.createGain();
    mix.gain.value = 0.28;
    var subG = ctx.createGain();
    subG.gain.value = 0.55;
    var amp = ctx.createGain();
    envADSR(amp, t, 0.02, 0.18, 0.78, 0.12, spec.gain, Math.max(0.05, dur - 0.28));

    var shaper = ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve(spec.drive || 1.55);
    shaper.oversample = '2x';

    osc1.connect(mix);
    osc2.connect(mix);
    osc3.connect(mix);
    mix.connect(filter);
    filter.connect(shaper);
    shaper.connect(amp);
    sub.connect(subG);
    subG.connect(amp);
    connectPan(ctx, amp, dest, spec.pan || 0);

    startStop(osc1, t, dur + 0.08);
    startStop(osc2, t, dur + 0.08);
    startStop(osc3, t, dur + 0.08);
    startStop(sub, t, dur + 0.08);
    startStop(lfo, t, dur + 0.08);
  }

  function playChordVoice(ctx, dest, t, freq, dur, spec, pan) {
    var osc1 = ctx.createOscillator();
    osc1.type = spec.typeA || 'sawtooth';
    osc1.frequency.value = freq;
    osc1.detune.value = spec.detuneA == null ? -8 : spec.detuneA;
    var osc2 = ctx.createOscillator();
    osc2.type = spec.typeB || 'triangle';
    osc2.frequency.value = freq;
    osc2.detune.value = spec.detuneB == null ? 9 : spec.detuneB;
    var osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.value = freq * (spec.octave || 1);

    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = spec.q || 1.2;
    var openHz = spec.openHz || 1800;
    filter.frequency.setValueAtTime(openHz, t);
    if (spec.closeHz) {
      filter.frequency.exponentialRampToValueAtTime(spec.closeHz, t + dur * 0.9);
    }

    var mix = ctx.createGain();
    mix.gain.value = 0.22;
    var sineG = ctx.createGain();
    sineG.gain.value = spec.sineGain == null ? 0.35 : spec.sineGain;
    var amp = ctx.createGain();
    envADSR(
      amp,
      t,
      spec.attack || 0.04,
      spec.decay || 0.2,
      spec.sustain == null ? 0.62 : spec.sustain,
      spec.release || 0.18,
      spec.gain,
      Math.max(0.02, dur - (spec.attack || 0.04) - (spec.decay || 0.2) - (spec.release || 0.18))
    );

    osc1.connect(mix);
    osc2.connect(mix);
    osc3.connect(sineG);
    mix.connect(filter);
    sineG.connect(filter);
    filter.connect(amp);
    connectPan(ctx, amp, dest, pan);

    startStop(osc1, t, dur + 0.08);
    startStop(osc2, t, dur + 0.08);
    startStop(osc3, t, dur + 0.08);
  }

  function playChord(ctx, dest, t, midis, dur, spec) {
    var i;
    var pan;
    var spread = spec.spread == null ? 0.42 : spec.spread;
    for (i = 0; i < midis.length; i++) {
      pan = midis.length === 1 ? 0 : ((i / (midis.length - 1)) * 2 - 1) * spread;
      playChordVoice(ctx, dest, t, mtof(midis[i]), dur, spec, pan);
    }
  }

  function playRhodes(ctx, dest, t, midis, dur, spec) {
    var i;
    var freq;
    var pan;
    var carrier;
    var mod;
    var modGain;
    var bell;
    var bellGain;
    var filter;
    var amp;
    var body;
    for (i = 0; i < midis.length; i++) {
      freq = mtof(midis[i]);
      pan = midis.length === 1 ? 0 : ((i / (midis.length - 1)) * 2 - 1) * 0.38;
      carrier = ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.value = freq;
      mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.value = freq * 2;
      modGain = ctx.createGain();
      modGain.gain.setValueAtTime(freq * 1.8, t);
      modGain.gain.exponentialRampToValueAtTime(freq * 0.15, t + 0.35);
      mod.connect(modGain);
      modGain.connect(carrier.frequency);

      bell = ctx.createOscillator();
      bell.type = 'sine';
      bell.frequency.value = freq * 4.02;
      bellGain = ctx.createGain();
      envAR(bellGain, t, 0.004, spec.gain * 0.12, 0.22);

      body = ctx.createOscillator();
      body.type = 'triangle';
      body.frequency.value = freq;
      var bodyG = ctx.createGain();
      bodyG.gain.value = 0.35;

      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(spec.openHz || 2400, t);
      filter.frequency.exponentialRampToValueAtTime(spec.closeHz || 700, t + dur);
      filter.Q.value = 0.9;

      amp = ctx.createGain();
      envADSR(amp, t, 0.008, 0.28, 0.45, spec.release || 0.22, spec.gain, Math.max(0.04, dur - 0.5));

      carrier.connect(filter);
      body.connect(bodyG);
      bodyG.connect(filter);
      filter.connect(amp);
      bell.connect(bellGain);
      bellGain.connect(amp);
      connectPan(ctx, amp, dest, pan);

      startStop(carrier, t, dur + 0.08);
      startStop(mod, t, dur + 0.08);
      startStop(bell, t, 0.3);
      startStop(body, t, dur + 0.08);
    }
  }

  function playStab(ctx, dest, t, midis, dur, spec) {
    playChord(ctx, dest, t, midis, dur, {
      typeA: 'sawtooth',
      typeB: 'square',
      detuneA: -11,
      detuneB: 13,
      attack: 0.006,
      decay: 0.08,
      sustain: 0.18,
      release: spec.release || 0.09,
      gain: spec.gain,
      openHz: spec.openHz || 1400,
      closeHz: spec.closeHz || 280,
      q: spec.q || 3.2,
      sineGain: 0.2,
      spread: 0.5
    });
  }

  function createFx(ctx, dest, bpm, wetDelay, wetSpace) {
    var delayIn = ctx.createGain();
    delayIn.gain.value = 1;
    var delay = ctx.createDelay(2);
    delay.delayTime.value = (60 / bpm) * 0.75;
    var fb = ctx.createGain();
    fb.gain.value = 0.28;
    var damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2600;
    var delayWet = ctx.createGain();
    delayWet.gain.value = wetDelay;
    delayIn.connect(delay);
    delay.connect(damp);
    damp.connect(fb);
    fb.connect(delay);
    damp.connect(delayWet);
    delayWet.connect(dest);

    var spaceIn = ctx.createGain();
    spaceIn.gain.value = 1;
    var taps = [0.029, 0.047, 0.071, 0.097];
    var i;
    var d;
    var g;
    var lp;
    for (i = 0; i < taps.length; i++) {
      d = ctx.createDelay(0.2);
      d.delayTime.value = taps[i];
      lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200 - i * 400;
      g = ctx.createGain();
      g.gain.value = wetSpace * (0.55 - i * 0.08);
      spaceIn.connect(d);
      d.connect(lp);
      lp.connect(g);
      g.connect(dest);
    }

    return { delay: delayIn, space: spaceIn };
  }

  function createMaster(ctx) {
    var input = ctx.createGain();
    input.gain.value = 0.92;
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 28;
    hp.Q.value = 0.7;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 10;
    comp.ratio.value = 3.4;
    comp.attack.value = 0.005;
    comp.release.value = 0.14;
    var shaper = ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve(1.18);
    shaper.oversample = '2x';
    var out = ctx.createGain();
    out.gain.value = 0.88;
    input.connect(hp);
    hp.connect(comp);
    comp.connect(shaper);
    shaper.connect(out);
    out.connect(ctx.destination);
    return input;
  }

  function stepTime(bar, step, beat, swing) {
    var sixteenth = beat / 4;
    var t = (bar * 16 + step) * sixteenth;
    if (step % 2 === 1) t += swing * sixteenth;
    return t;
  }

  function arrangeHouse(ctx, buses, noise, pink, def) {
    var beat = 60 / def.bpm;
    var swing = 0.12;
    var bar;
    var s;
    var t;
    var chords = [
      [53, 56, 60, 63, 67],
      [49, 53, 56, 60, 64],
      [56, 60, 63, 67, 70],
      [51, 55, 58, 62, 65]
    ];
    var bassLine = [
      [29, 0, 29, 36, 0, 32, 29, 0, 29, 0, 27, 29, 0, 36, 32, 0],
      [25, 0, 25, 32, 0, 29, 25, 0, 25, 0, 24, 25, 0, 32, 29, 0],
      [32, 0, 32, 39, 0, 36, 32, 0, 32, 0, 31, 32, 0, 39, 36, 0],
      [27, 0, 27, 34, 0, 31, 27, 0, 27, 0, 26, 27, 0, 34, 31, 0]
    ];
    var chord;
    var note;
    var dur;
    var fill;

    for (bar = 0; bar < def.bars; bar++) {
      fill = bar === 7;
      chord = chords[bar % 4];
      playChord(ctx, buses.pad, bar * 4 * beat, chord, beat * 3.85, {
        typeA: 'sawtooth',
        typeB: 'triangle',
        detuneA: -7,
        detuneB: 8,
        attack: 0.08,
        decay: 0.35,
        sustain: 0.7,
        release: 0.28,
        gain: bar < 2 ? 0.07 : 0.09,
        openHz: 1650,
        closeHz: 780,
        q: 0.9,
        sineGain: 0.42,
        spread: 0.48
      });
      playChord(ctx, buses.delay, bar * 4 * beat + beat * 1.5, chord, beat * 0.42, {
        typeA: 'triangle',
        typeB: 'sine',
        attack: 0.01,
        decay: 0.12,
        sustain: 0.3,
        release: 0.16,
        gain: 0.055,
        openHz: 2100,
        closeHz: 900,
        q: 1.1,
        sineGain: 0.5,
        spread: 0.55
      });

      for (s = 0; s < 16; s++) {
        t = stepTime(bar, s, beat, swing);
        if (s % 4 === 0) {
          playKick(ctx, buses.drums, noise, t, {
            startHz: 148,
            endHz: 49,
            pitchTime: 0.07,
            decay: 0.34,
            gain: 0.95,
            drive: 1.35,
            click: 0.16,
            clickHz: 1500,
            sub: 0.62,
            noise: 0.08,
            noiseHp: 2200
          });
        }
        if (s === 4 || s === 12) {
          playClap(ctx, buses.drums, noise, t, {
            gain: 0.42,
            decay: 0.16,
            freq: 1350,
            pan: 0.04
          });
        }
        if (s % 4 === 2) {
          playHat(ctx, buses.hats, noise, t, {
            gain: 0.16,
            open: false,
            decay: 0.05,
            freq: 8200,
            pan: s === 6 || s === 14 ? 0.22 : -0.18
          });
        } else if (s % 2 === 1) {
          playHat(ctx, buses.hats, noise, t, {
            gain: 0.055,
            open: false,
            decay: 0.032,
            freq: 9000,
            pan: s === 7 || s === 15 ? 0.3 : -0.26
          });
        }
        if ((s === 14 && bar % 2 === 1) || (fill && s === 10)) {
          playHat(ctx, buses.hats, noise, t, {
            gain: 0.13,
            open: true,
            decay: 0.2,
            freq: 7000,
            pan: 0.28
          });
        }
        if (bar >= 1) {
          playShaker(ctx, buses.hats, noise, t, {
            gain: s % 2 === 0 ? 0.035 : 0.055,
            decay: 0.05,
            pan: 0.4
          });
        }
        if (fill && s >= 12 && s % 2 === 0) {
          playClap(ctx, buses.drums, noise, t, {
            gain: 0.18,
            decay: 0.08,
            freq: 1600,
            pan: (s - 14) * 0.08
          });
        }

        note = bassLine[bar % 4][s];
        if (note) {
          dur = beat * 0.42;
          playBass(ctx, buses.bass, t, {
            freq: mtof(note),
            dur: dur,
            gain: 0.34,
            openHz: 780,
            closeHz: 160,
            q: 5.2,
            filterDecay: 0.16,
            attack: 0.006,
            decay: 0.1,
            sustain: 0.5,
            release: 0.07,
            sawGain: 0.48,
            sqGain: 0.22,
            subGain: 0.78,
            drive: 1.25,
            typeA: 'sawtooth',
            typeB: 'square'
          });
        }
      }

      if (bar === 0) {
        noiseVoice(ctx, pink, buses.space, 0, beat * 4, {
          type: 'highpass',
          freq: 6000,
          q: 0.5,
          gain: 0.012,
          attack: 0.2,
          release: beat * 3.6,
          pan: 0
        });
      }
    }
  }

  function arrangeTechno(ctx, buses, noise, pink, def) {
    var beat = 60 / def.bpm;
    var swing = 0.03;
    var bar;
    var s;
    var t;
    var stabs = [
      [48, 51, 55],
      [44, 48, 51],
      [41, 44, 48],
      [43, 46, 50]
    ];
    var bassNotes = [24, 24, 24, 27, 24, 24, 22, 24, 24, 24, 24, 27, 24, 22, 24, 27];
    var note;
    var fill;

    playChord(ctx, buses.pad, 0, [36, 39, 43, 46], def.bars * 4 * beat, {
      typeA: 'sawtooth',
      typeB: 'sawtooth',
      detuneA: -14,
      detuneB: 16,
      attack: 0.4,
      decay: 0.6,
      sustain: 0.55,
      release: 0.5,
      gain: 0.045,
      openHz: 620,
      closeHz: 240,
      q: 1.4,
      sineGain: 0.25,
      spread: 0.6
    });

    for (bar = 0; bar < def.bars; bar++) {
      fill = bar === 7;
      for (s = 0; s < 16; s++) {
        t = stepTime(bar, s, beat, swing);
        if (s % 4 === 0) {
          playKick(ctx, buses.drums, noise, t, {
            startHz: 186,
            endHz: 46,
            pitchTime: 0.045,
            decay: 0.26,
            gain: 1.02,
            drive: 2.15,
            click: 0.32,
            clickHz: 2200,
            sub: 0.48,
            noise: 0.16,
            noiseHp: 2800
          });
        }
        if (s === 4 || s === 12) {
          playSnare(ctx, buses.drums, noise, t, {
            gain: 0.38,
            decay: 0.14,
            toneHz: 210,
            noiseHz: 2100,
            snapHz: 7200,
            pan: 0
          });
          playClap(ctx, buses.drums, noise, t + 0.006, {
            gain: 0.22,
            decay: 0.11,
            freq: 1700,
            pan: -0.06
          });
        }
        playHat(ctx, buses.hats, noise, t, {
          gain: s % 4 === 2 ? 0.15 : s % 2 === 0 ? 0.09 : 0.07,
          open: s === 14 && bar % 2 === 1,
          decay: s === 14 && bar % 2 === 1 ? 0.12 : 0.032,
          freq: 9000,
          metalHz: 11800,
          pan: s % 2 === 0 ? -0.12 : 0.16
        });
        if (s === 2 || s === 6 || s === 10 || (s === 15 && bar % 2 === 0)) {
          playMetal(ctx, buses.perc, t, {
            freq: s === 15 ? 3100 : 2450,
            gain: 0.11,
            decay: 0.07,
            pan: s === 6 ? 0.35 : -0.3
          });
        }
        if (s === 7 || s === 11) {
          playRim(ctx, buses.perc, noise, t, {
            gain: 0.16,
            freq: 760,
            pan: 0.25
          });
        }
        if (fill && s >= 8) {
          playMetal(ctx, buses.perc, t, {
            freq: 1800 + s * 90,
            gain: 0.08,
            decay: 0.05,
            pan: (s - 12) * 0.1
          });
        }

        note = bassNotes[s];
        if (s % 2 === 0 || bar >= 4) {
          playBass(ctx, buses.bass, t, {
            freq: mtof(note),
            dur: beat * 0.22,
            gain: 0.3,
            openHz: 540,
            closeHz: 120,
            q: 6.4,
            filterDecay: 0.09,
            attack: 0.004,
            decay: 0.06,
            sustain: 0.35,
            release: 0.05,
            sawGain: 0.62,
            sqGain: 0.3,
            subGain: 0.55,
            drive: 1.7,
            typeA: 'sawtooth',
            typeB: 'square'
          });
        }
      }

      if (bar % 2 === 1) {
        playStab(ctx, buses.stab, (bar * 4 + 1.5) * beat, stabs[bar % 4], beat * 0.28, {
          gain: 0.11,
          openHz: 980,
          closeHz: 220,
          q: 4.2,
          release: 0.08
        });
        playStab(ctx, buses.delay, (bar * 4 + 3.25) * beat, stabs[(bar + 1) % 4], beat * 0.18, {
          gain: 0.08,
          openHz: 1200,
          closeHz: 260,
          q: 3.6,
          release: 0.06
        });
      } else {
        playStab(ctx, buses.stab, (bar * 4 + 2.5) * beat, stabs[bar % 4], beat * 0.22, {
          gain: 0.1,
          openHz: 860,
          closeHz: 200,
          q: 4.8,
          release: 0.07
        });
      }
    }

    noiseVoice(ctx, pink, buses.space, 0, def.bars * 4 * beat, {
      type: 'bandpass',
      freq: 1800,
      q: 0.4,
      gain: 0.018,
      attack: 0.3,
      release: def.bars * 4 * beat - 0.4,
      pan: 0
    });
  }

  function arrangeDnb(ctx, buses, noise, pink, def) {
    var beat = 60 / def.bpm;
    var swing = 0.06;
    var bar;
    var s;
    var t;
    var kicksA = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0];
    var snaresA = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
    var kicksB = [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0];
    var snaresB = [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0];
    var ghosts = [0, 0, 0, 0.35, 0, 0, 0, 0.28, 0, 0, 0, 0.32, 0, 0, 0.22, 0.4];
    var chords = [
      [45, 48, 52, 55],
      [41, 45, 48, 52],
      [48, 52, 55, 59],
      [43, 47, 50, 53]
    ];
    var bassRoots = [33, 33, 29, 29, 36, 36, 31, 31];
    var kicks;
    var snares;
    var fill;
    var hatGain;

    for (bar = 0; bar < def.bars; bar++) {
      fill = bar === 7;
      kicks = bar % 2 === 0 ? kicksA : kicksB;
      snares = bar % 2 === 0 ? snaresA : snaresB;

      playChord(ctx, buses.pad, bar * 4 * beat, chords[bar % 4], beat * 3.9, {
        typeA: 'sawtooth',
        typeB: 'triangle',
        detuneA: -10,
        detuneB: 12,
        attack: 0.12,
        decay: 0.4,
        sustain: 0.58,
        release: 0.3,
        gain: 0.06,
        openHz: 1400,
        closeHz: 520,
        q: 1.1,
        sineGain: 0.38,
        spread: 0.52
      });

      playReese(ctx, buses.bass, bar * 4 * beat, {
        freq: mtof(bassRoots[bar]),
        dur: beat * 3.85,
        gain: 0.32,
        openHz: bar % 2 === 0 ? 780 : 640,
        closeHz: 240,
        q: 7.2,
        lfoHz: 0.5 + (bar % 3) * 0.18,
        lfoDepth: 210,
        drive: 1.6,
        detuneA: -18,
        detuneB: 21
      });

      for (s = 0; s < 16; s++) {
        t = stepTime(bar, s, beat, swing);
        if (kicks[s]) {
          playKick(ctx, buses.drums, noise, t, {
            startHz: 168,
            endHz: 54,
            pitchTime: 0.038,
            decay: 0.18,
            gain: 0.92,
            drive: 1.7,
            click: 0.26,
            clickHz: 1900,
            sub: 0.5,
            noise: 0.14,
            noiseHp: 2600
          });
        }
        if (snares[s]) {
          playSnare(ctx, buses.drums, noise, t, {
            gain: 0.5,
            decay: 0.13,
            toneHz: 188,
            noiseHz: 1950,
            snapHz: 7800,
            pan: 0.02
          });
        } else if (ghosts[s] && bar >= 1) {
          playSnare(ctx, buses.drums, noise, t, {
            gain: 0.5 * ghosts[s],
            decay: 0.07,
            toneHz: 200,
            noiseHz: 2400,
            snapHz: 8000,
            pan: 0.1
          });
        }
        hatGain = s % 2 === 0 ? 0.11 : 0.075;
        if (s % 4 === 2) hatGain = 0.14;
        playHat(ctx, buses.hats, noise, t, {
          gain: hatGain,
          open: s === 14 && bar % 2 === 1,
          decay: s === 14 && bar % 2 === 1 ? 0.1 : 0.028,
          freq: 8600,
          pan: s % 2 === 0 ? -0.2 : 0.24
        });
        if (s === 3 || s === 11) {
          playRim(ctx, buses.perc, noise, t, {
            gain: 0.12,
            freq: 900,
            pan: -0.22
          });
        }
        if (fill && s >= 12) {
          playSnare(ctx, buses.drums, noise, t, {
            gain: 0.22 + (s - 12) * 0.05,
            decay: 0.06,
            toneHz: 210,
            noiseHz: 2600,
            snapHz: 8500,
            pan: (s - 14) * 0.12
          });
        }
      }
    }

    noiseVoice(ctx, pink, buses.space, 0, def.bars * 4 * beat, {
      type: 'highpass',
      freq: 5000,
      q: 0.5,
      gain: 0.014,
      attack: 0.15,
      release: def.bars * 4 * beat - 0.2,
      pan: 0
    });
  }

  function arrangeHiphop(ctx, buses, noise, pink, def) {
    var beat = 60 / def.bpm;
    var swing = 0.28;
    var bar;
    var s;
    var t;
    var kicksA = [1, 0, 0, 0.45, 0, 0, 1, 0, 0, 0, 0.7, 0, 0, 0, 0, 0];
    var kicksB = [1, 0, 0, 0, 0, 0, 0.8, 0, 1, 0, 0, 0.5, 0, 0, 0.4, 0];
    var snares = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0.28, 1, 0, 0, 0.18];
    var chords = [
      [50, 53, 57, 60, 64],
      [43, 47, 50, 53, 57, 64],
      [48, 52, 55, 59, 62],
      [45, 48, 52, 55, 59]
    ];
    var bassNotes = [
      [26, 0, 0, 0, 0, 0, 0, 0, 26, 0, 0, 0, 33, 0, 0, 0],
      [31, 0, 0, 0, 0, 0, 31, 0, 0, 0, 0, 0, 28, 0, 0, 0],
      [24, 0, 0, 0, 0, 0, 0, 0, 24, 0, 0, 0, 31, 0, 28, 0],
      [21, 0, 0, 0, 0, 0, 28, 0, 21, 0, 0, 0, 26, 0, 0, 0]
    ];
    var kicks;
    var note;
    var fill;
    var hatGain;

    noiseVoice(ctx, pink, buses.space, 0, def.bars * 4 * beat, {
      type: 'bandpass',
      freq: 2400,
      q: 0.35,
      gain: 0.02,
      attack: 0.05,
      release: def.bars * 4 * beat - 0.1,
      pan: 0
    });

    for (bar = 0; bar < def.bars; bar++) {
      fill = bar === 7;
      kicks = bar % 2 === 0 ? kicksA : kicksB;

      playRhodes(ctx, buses.pad, bar * 4 * beat, chords[bar % 4], beat * 1.7, {
        gain: 0.085,
        openHz: 2200,
        closeHz: 640,
        release: 0.28
      });
      playRhodes(ctx, buses.delay, bar * 4 * beat + beat * 2.5, chords[bar % 4], beat * 1.15, {
        gain: 0.06,
        openHz: 1800,
        closeHz: 520,
        release: 0.22
      });

      for (s = 0; s < 16; s++) {
        t = stepTime(bar, s, beat, swing);
        if (kicks[s]) {
          playKick(ctx, buses.drums, noise, t, {
            startHz: 118,
            endHz: 41,
            pitchTime: 0.09,
            decay: 0.42,
            gain: 0.78 * kicks[s] + 0.18,
            drive: 1.22,
            click: 0.1,
            clickHz: 1100,
            sub: 0.85,
            noise: 0.05,
            noiseHp: 1800
          });
        }
        if (snares[s]) {
          playSnare(ctx, buses.drums, noise, t, {
            gain: 0.46 * snares[s] + 0.08,
            decay: snares[s] > 0.5 ? 0.18 : 0.08,
            toneHz: 176,
            noiseHz: 1600,
            snapHz: 6200,
            pan: 0.03
          });
          if (snares[s] > 0.5) {
            playClap(ctx, buses.drums, noise, t + 0.01, {
              gain: 0.16,
              decay: 0.12,
              freq: 1250,
              pan: -0.08
            });
          }
        }
        hatGain = s % 4 === 0 ? 0.12 : s % 2 === 0 ? 0.08 : 0.1;
        playHat(ctx, buses.hats, noise, t, {
          gain: hatGain,
          open: s === 10 && bar % 2 === 1,
          decay: s === 10 && bar % 2 === 1 ? 0.16 : 0.04,
          freq: 7400,
          pan: s % 2 === 0 ? -0.16 : 0.2
        });
        if (s === 7 || s === 15) {
          playShaker(ctx, buses.hats, noise, t, {
            gain: 0.05,
            decay: 0.07,
            pan: 0.42
          });
        }
        if (fill && (s === 12 || s === 13 || s === 14 || s === 15)) {
          playSnare(ctx, buses.drums, noise, t, {
            gain: 0.16 + (s - 12) * 0.06,
            decay: 0.07,
            toneHz: 190,
            noiseHz: 2000,
            snapHz: 7000,
            pan: (s - 13.5) * 0.1
          });
        }

        note = bassNotes[bar % 4][s];
        if (note) {
          playBass(ctx, buses.bass, t, {
            freq: mtof(note),
            dur: beat * (s === 0 || s === 8 ? 1.55 : 0.7),
            gain: 0.4,
            openHz: 280,
            closeHz: 90,
            q: 2.2,
            filterDecay: 0.28,
            attack: 0.012,
            decay: 0.18,
            sustain: 0.72,
            release: 0.12,
            sawGain: 0.12,
            sqGain: 0.08,
            subGain: 1,
            drive: 1.08,
            typeA: 'triangle',
            typeB: 'sine'
          });
        }
      }
    }
  }

  function postProcess(buffer) {
    var channels = buffer.numberOfChannels;
    var length = buffer.length;
    var fade = Math.min(96, Math.floor(length / 32));
    var peak = 0;
    var c;
    var i;
    var data;
    var mean;
    var sample;
    var g;
    var env;

    for (c = 0; c < channels; c++) {
      data = buffer.getChannelData(c);
      mean = 0;
      for (i = 0; i < length; i++) mean += data[i];
      mean /= length;
      for (i = 0; i < length; i++) {
        data[i] -= mean;
        sample = Math.abs(data[i]);
        if (sample > peak) peak = sample;
      }
    }

    g = peak > 0.00001 ? 0.89 / peak : 1;
    for (c = 0; c < channels; c++) {
      data = buffer.getChannelData(c);
      for (i = 0; i < length; i++) {
        env = 1;
        if (i < fade) env = i / fade;
        if (i > length - 1 - fade) env = (length - 1 - i) / fade;
        data[i] = clamp(data[i] * g * env, -1, 1);
      }
    }
    return buffer;
  }

  function createBuses(ctx, master, fx) {
    var drums = ctx.createGain();
    drums.gain.value = 1;
    var hats = ctx.createGain();
    hats.gain.value = 0.92;
    var perc = ctx.createGain();
    perc.gain.value = 0.85;
    var bass = ctx.createGain();
    bass.gain.value = 1;
    var pad = ctx.createGain();
    pad.gain.value = 1;
    var stab = ctx.createGain();
    stab.gain.value = 1;
    var delay = ctx.createGain();
    delay.gain.value = 1;
    var space = ctx.createGain();
    space.gain.value = 1;

    drums.connect(master);
    hats.connect(master);
    perc.connect(master);
    bass.connect(master);
    pad.connect(master);
    pad.connect(fx.space);
    stab.connect(master);
    stab.connect(fx.delay);
    delay.connect(fx.delay);
    delay.connect(fx.space);
    space.connect(fx.space);
    space.connect(master);

    return {
      drums: drums,
      hats: hats,
      perc: perc,
      bass: bass,
      pad: pad,
      stab: stab,
      delay: delay,
      space: space
    };
  }

  async function renderTrack(id) {
    var def = findDef(id);
    var Ctor;
    var duration;
    var frames;
    var ctx;
    var master;
    var fx;
    var buses;
    var noise;
    var pink;
    var rendered;

    if (!def) {
      throw new Error('Unknown track id: ' + id);
    }

    Ctor = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    if (!Ctor) {
      throw new Error('OfflineAudioContext is not available');
    }

    duration = loopDuration(def);
    frames = Math.max(1, Math.round(duration * SAMPLE_RATE));
    ctx = new Ctor(2, frames, SAMPLE_RATE);
    master = createMaster(ctx);
    fx = createFx(
      ctx,
      master,
      def.bpm,
      def.id === 'techno' ? 0.16 : def.id === 'hiphop' ? 0.2 : 0.18,
      def.id === 'dnb' ? 0.22 : 0.16
    );
    buses = createBuses(ctx, master, fx);
    noise = makeNoiseBuffer(ctx, 2.4);
    pink = makePinkNoiseBuffer(ctx, 2.8);

    if (def.id === 'house') arrangeHouse(ctx, buses, noise, pink, def);
    else if (def.id === 'techno') arrangeTechno(ctx, buses, noise, pink, def);
    else if (def.id === 'dnb') arrangeDnb(ctx, buses, noise, pink, def);
    else arrangeHiphop(ctx, buses, noise, pink, def);

    rendered = await ctx.startRendering();
    return postProcess(rendered);
  }

  root.DeckPulseTracks = {
    defs: defs,
    renderTrack: renderTrack,
    makeNoiseBuffer: makeNoiseBuffer
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
