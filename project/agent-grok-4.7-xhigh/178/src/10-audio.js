const audio = {
  ctx: null,
  ready: false,
  nodes: {},
  jackNodes: {},
  cableLinks: [],
  analyserA: null,
  analyserB: null,
  cvBuf: new Float32Array(256),
  timeBufA: new Float32Array(2048),
  timeBufB: new Float32Array(2048),
  freqBuf: new Uint8Array(1024),
  irTimer: 0,
};

function getAudioState() {
  if (!audio.ctx) return "none";
  return audio.ctx.state;
}

function makeDriveCurve(amount) {
  const n = 2048;
  const curve = new Float32Array(n);
  const k = 1 + amount * 18;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  return curve;
}

function makeSoftClipCurve() {
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(1.35 * x);
  }
  return curve;
}

function makeUniCurve() {
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = (x + 1) * 0.5;
  }
  return curve;
}

function makePulseWave(ctx, duty) {
  const n = 64;
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  const d = Math.min(0.9, Math.max(0.1, duty));
  for (let k = 1; k < n; k++) {
    imag[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * d);
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

function fillNoiseBuffer(ctx, pink) {
  const len = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    if (!pink) {
      data[i] = white * 0.7;
    } else {
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  }
  return buf;
}

function makeImpulse(ctx, size, decay, tone, type) {
  const seconds = 0.35 + size * (type === "plate" ? 2.1 : 3.4);
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  const damp = Math.max(0.08, Math.min(0.92, 1 - tone / 14000));
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(1 - t, 1.15 + decay * (type === "plate" ? 2.2 : 3.4));
      const noise = Math.random() * 2 - 1;
      lp += (noise - lp) * (1 - damp);
      const early = i < ctx.sampleRate * 0.03 ? (Math.random() * 2 - 1) * (1 - i / (ctx.sampleRate * 0.03)) * 0.6 : 0;
      const stereo = ch === 0 ? 1 : 0.92;
      data[i] = (lp * env + early) * stereo * (type === "plate" ? 0.55 : 0.42);
    }
  }
  return buf;
}

function startLoopingBuffer(ctx, buffer) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.start();
  return src;
}

function makeConst(ctx, value) {
  const n = ctx.createConstantSource();
  n.offset.value = value;
  n.start();
  return n;
}

function makeJackGain(ctx) {
  const g = ctx.createGain();
  g.gain.value = 1;
  return g;
}

function attachAnalyser(ctx, node, fft) {
  const a = ctx.createAnalyser();
  a.fftSize = fft || 2048;
  a.smoothingTimeConstant = 0.55;
  node.connect(a);
  return a;
}

function buildAudioGraph() {
  const ctx = audio.ctx;
  const n = audio.nodes;

  n.osc1Gain = ctx.createGain();
  n.osc2Gain = ctx.createGain();
  n.vcoMix = ctx.createGain();
  n.fmAmt = ctx.createGain();
  n.fmIn = makeJackGain(ctx);
  n.voctIn = makeJackGain(ctx);
  n.pwmIn = makeJackGain(ctx);

  n.lfoDepth = ctx.createGain();
  n.lfoUni = ctx.createWaveShaper();
  n.lfoUni.curve = makeUniCurve();
  n.lfoClk = makeJackGain(ctx);

  n.noiseWhiteGain = ctx.createGain();
  n.noisePinkGain = ctx.createGain();
  n.noiseTrig = makeJackGain(ctx);
  n.noiseIn = makeJackGain(ctx);
  n.shOut = makeConst(ctx, 0);

  n.vcfIn = makeJackGain(ctx);
  n.vcfDrive = ctx.createWaveShaper();
  n.vcfDrive.curve = makeDriveCurve(0.45);
  n.vcfDrive.oversample = "2x";
  n.vcfPoles = [0, 1, 2, 3].map(() => {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 800;
    f.Q.value = 0.7;
    return f;
  });
  n.vcfOut = ctx.createGain();
  n.vcfClip = ctx.createWaveShaper();
  n.vcfClip.curve = makeSoftClipCurve();
  n.vcfCutIn = makeJackGain(ctx);
  n.vcfEnvIn = makeJackGain(ctx);
  n.vcfResIn = makeJackGain(ctx);
  n.vcfCutMod = ctx.createGain();
  n.vcfEnvMod = ctx.createGain();

  n.envGateIn = makeJackGain(ctx);
  n.envOut = makeConst(ctx, 0);
  n.envInv = makeConst(ctx, 1);

  n.vcaIn1 = makeJackGain(ctx);
  n.vcaIn2 = makeJackGain(ctx);
  n.vcaRet = makeJackGain(ctx);
  n.vcaCvIn = makeJackGain(ctx);
  n.vcaCh1 = ctx.createGain();
  n.vcaCh2 = ctx.createGain();
  n.vcaRetG = ctx.createGain();
  n.vcaSum = ctx.createGain();
  n.vcaAmp = ctx.createGain();
  n.vcaSend = ctx.createGain();
  n.vcaMain = ctx.createGain();

  n.seqClk = makeConst(ctx, 0);
  n.seqPitch = makeConst(ctx, 0);
  n.seqGate = makeConst(ctx, 0);
  n.seqAccent = makeConst(ctx, 0);
  n.seqClkIn = makeJackGain(ctx);

  n.fxIn = makeJackGain(ctx);
  n.fxTimeCv = makeJackGain(ctx);
  n.fxMixCv = makeJackGain(ctx);
  n.dlyL = ctx.createDelay(1.5);
  n.dlyR = ctx.createDelay(1.5);
  n.dlyFbL = ctx.createGain();
  n.dlyFbR = ctx.createGain();
  n.dlyDampL = ctx.createBiquadFilter();
  n.dlyDampR = ctx.createBiquadFilter();
  n.dlyDampL.type = "lowpass";
  n.dlyDampR.type = "lowpass";
  n.dlyWetL = ctx.createGain();
  n.dlyWetR = ctx.createGain();
  n.dlyDry = ctx.createGain();
  n.fxMergeL = ctx.createGain();
  n.fxMergeR = ctx.createGain();
  n.convolver = ctx.createConvolver();
  n.revTone = ctx.createBiquadFilter();
  n.revTone.type = "lowpass";
  n.revWet = ctx.createGain();
  n.revDryL = ctx.createGain();
  n.revDryR = ctx.createGain();
  n.fxOutL = ctx.createGain();
  n.fxOutR = ctx.createGain();
  n.fxClipL = ctx.createWaveShaper();
  n.fxClipR = ctx.createWaveShaper();
  n.fxClipL.curve = makeSoftClipCurve();
  n.fxClipR.curve = makeSoftClipCurve();

  n.scopeA = makeJackGain(ctx);
  n.scopeB = makeJackGain(ctx);
  n.scopeTrig = makeJackGain(ctx);

  n.masterSum = ctx.createGain();
  n.limiter = ctx.createDynamicsCompressor();
  n.limiter.threshold.value = -10;
  n.limiter.knee.value = 8;
  n.limiter.ratio.value = 12;
  n.limiter.attack.value = 0.003;
  n.limiter.release.value = 0.12;
  n.softclip = ctx.createWaveShaper();
  n.softclip.curve = makeSoftClipCurve();
  n.masterGain = ctx.createGain();
  n.muteGain = ctx.createGain();
  n.splitter = ctx.createChannelSplitter(2);
  n.merger = ctx.createChannelMerger(2);

  rebuildOscillators();
  n.osc1Gain.connect(n.vcoMix);
  n.osc2Gain.connect(n.vcoMix);

  n.lfo = ctx.createOscillator();
  n.lfo.type = "sine";
  n.lfo.frequency.value = 1.6;
  n.lfo.connect(n.lfoDepth);
  n.lfoDepth.connect(n.lfoUni);
  n.lfo.start();

  n.noiseWhite = startLoopingBuffer(ctx, fillNoiseBuffer(ctx, false));
  n.noisePink = startLoopingBuffer(ctx, fillNoiseBuffer(ctx, true));
  n.noiseWhite.connect(n.noiseWhiteGain);
  n.noisePink.connect(n.noisePinkGain);

  n.vcfIn.connect(n.vcfDrive);
  n.vcfDrive.connect(n.vcfPoles[0]);
  n.vcfPoles[0].connect(n.vcfPoles[1]);
  n.vcfPoles[1].connect(n.vcfPoles[2]);
  n.vcfPoles[2].connect(n.vcfPoles[3]);
  n.vcfPoles[3].connect(n.vcfClip);
  n.vcfClip.connect(n.vcfOut);

  n.vcaIn1.connect(n.vcaCh1);
  n.vcaIn2.connect(n.vcaCh2);
  n.vcaRet.connect(n.vcaRetG);
  n.vcaCh1.connect(n.vcaSum);
  n.vcaCh2.connect(n.vcaSum);
  n.vcaRetG.connect(n.vcaSum);
  n.vcaSum.connect(n.vcaAmp);
  n.vcaAmp.connect(n.vcaSend);
  n.vcaAmp.connect(n.vcaMain);
  n.vcaMain.connect(n.masterSum);

  n.fxIn.connect(n.dlyDry);
  n.fxIn.connect(n.dlyL);
  n.fxIn.connect(n.dlyR);
  n.dlyL.connect(n.dlyDampL);
  n.dlyR.connect(n.dlyDampR);
  n.dlyDampL.connect(n.dlyFbL);
  n.dlyDampR.connect(n.dlyFbR);
  n.dlyFbL.connect(n.dlyR);
  n.dlyFbR.connect(n.dlyL);
  n.dlyDampL.connect(n.dlyWetL);
  n.dlyDampR.connect(n.dlyWetR);
  n.dlyDry.connect(n.fxMergeL);
  n.dlyDry.connect(n.fxMergeR);
  n.dlyWetL.connect(n.fxMergeL);
  n.dlyWetR.connect(n.fxMergeR);
  n.fxMergeL.connect(n.revDryL);
  n.fxMergeR.connect(n.revDryR);
  n.fxMergeL.connect(n.convolver);
  n.convolver.connect(n.revTone);
  n.revTone.connect(n.revWet);
  n.revDryL.connect(n.fxClipL);
  n.revDryR.connect(n.fxClipR);
  n.revWet.connect(n.fxClipL);
  n.revWet.connect(n.fxClipR);
  n.fxClipL.connect(n.fxOutL);
  n.fxClipR.connect(n.fxOutR);

  n.masterSum.connect(n.limiter);
  n.limiter.connect(n.softclip);
  n.softclip.connect(n.masterGain);
  n.masterGain.connect(n.muteGain);
  n.muteGain.connect(ctx.destination);
  n.muteGain.connect(n.splitter);

  audio.analyserA = attachAnalyser(ctx, n.scopeA, 2048);
  audio.analyserB = attachAnalyser(ctx, n.scopeB, 2048);
  audio.masterAnalyserL = attachAnalyser(ctx, n.muteGain, 2048);
  audio.cvAnalysers = {};
  const cvIds = [
    "vco.voct", "vco.fm", "vco.pwm", "lfo.clk", "noise.trig", "noise.in",
    "vcf.cut", "vcf.env", "vcf.res", "env.gate", "vca.cv", "seq.clkIn",
    "fx.timeCv", "fx.mixCv", "scope.trig",
  ];
  cvIds.forEach((id) => {
    audio.cvAnalysers[id] = attachAnalyser(ctx, jackInputNode(id), 256);
  });

  audio.jackNodes = {
    "vco.voct": n.voctIn,
    "vco.fm": n.fmIn,
    "vco.pwm": n.pwmIn,
    "vco.osc1": n.osc1Gain,
    "vco.osc2": n.osc2Gain,
    "vco.mix": n.vcoMix,
    "lfo.clk": n.lfoClk,
    "lfo.bi": n.lfoDepth,
    "lfo.uni": n.lfoUni,
    "noise.trig": n.noiseTrig,
    "noise.in": n.noiseIn,
    "noise.white": n.noiseWhiteGain,
    "noise.pink": n.noisePinkGain,
    "noise.sh": n.shOut,
    "vcf.in": n.vcfIn,
    "vcf.cut": n.vcfCutIn,
    "vcf.env": n.vcfEnvIn,
    "vcf.res": n.vcfResIn,
    "vcf.out": n.vcfOut,
    "env.gate": n.envGateIn,
    "env.out": n.envOut,
    "env.inv": n.envInv,
    "vca.in1": n.vcaIn1,
    "vca.in2": n.vcaIn2,
    "vca.cv": n.vcaCvIn,
    "vca.fxRet": n.vcaRet,
    "vca.toFx": n.vcaSend,
    "vca.main": n.vcaMain,
    "seq.clkIn": n.seqClkIn,
    "seq.clk": n.seqClk,
    "seq.pitch": n.seqPitch,
    "seq.gate": n.seqGate,
    "seq.accent": n.seqAccent,
    "fx.in": n.fxIn,
    "fx.timeCv": n.fxTimeCv,
    "fx.mixCv": n.fxMixCv,
    "fx.outL": n.fxOutL,
    "fx.outR": n.fxOutR,
    "scope.chA": n.scopeA,
    "scope.chB": n.scopeB,
    "scope.trig": n.scopeTrig,
  };

  n.fmIn.connect(n.fmAmt);
  n.fmAmt.connect(n.osc1.frequency);
  n.osc2Gain.connect(n.fmAmt);

  updateImpulse(true);
  syncAudioParams();
}

function jackInputNode(id) {
  const map = {
    "vco.voct": "voctIn",
    "vco.fm": "fmIn",
    "vco.pwm": "pwmIn",
    "lfo.clk": "lfoClk",
    "noise.trig": "noiseTrig",
    "noise.in": "noiseIn",
    "vcf.in": "vcfIn",
    "vcf.cut": "vcfCutIn",
    "vcf.env": "vcfEnvIn",
    "vcf.res": "vcfResIn",
    "env.gate": "envGateIn",
    "vca.in1": "vcaIn1",
    "vca.in2": "vcaIn2",
    "vca.cv": "vcaCvIn",
    "vca.fxRet": "vcaRet",
    "seq.clkIn": "seqClkIn",
    "fx.in": "fxIn",
    "fx.timeCv": "fxTimeCv",
    "fx.mixCv": "fxMixCv",
    "scope.chA": "scopeA",
    "scope.chB": "scopeB",
    "scope.trig": "scopeTrig",
  };
  return audio.nodes[map[id]];
}

function applyOscWave(osc, wave, pwm) {
  if (wave === "square") {
    osc.setPeriodicWave(makePulseWave(audio.ctx, pwm));
  } else {
    osc.type = wave;
  }
}

function rebuildOscillators() {
  const ctx = audio.ctx;
  const n = audio.nodes;
  const f1 = n.osc1 ? n.osc1.frequency.value : 110;
  const f2 = n.osc2 ? n.osc2.frequency.value : 220;
  if (n.osc1) {
    try { n.osc1.stop(); } catch (_) {}
    try { n.osc1.disconnect(); } catch (_) {}
  }
  if (n.osc2) {
    try { n.osc2.stop(); } catch (_) {}
    try { n.osc2.disconnect(); } catch (_) {}
  }
  n.osc1 = ctx.createOscillator();
  n.osc2 = ctx.createOscillator();
  applyOscWave(n.osc1, state.switches.osc1Wave, state.knobs.osc1Pwm);
  applyOscWave(n.osc2, state.switches.osc2Wave, 0.5);
  n.osc1.frequency.value = f1;
  n.osc2.frequency.value = f2;
  n.osc1.connect(n.osc1Gain);
  n.osc2.connect(n.osc2Gain);
  n.osc1.start();
  n.osc2.start();
  if (n.fmAmt) {
    n.osc2Gain.connect(n.fmAmt);
    n.fmAmt.connect(n.osc1.frequency);
  }
}

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function currentPitchVolts() {
  if (state.kbdPitch != null) return state.kbdPitch;
  const voctPatched = state.cables.some((c) => c.to === "vco.voct");
  if (voctPatched && audio.ready) return readCv("vco.voct");
  if (state.switches.seqRunning) return state.seqPitch;
  return 0;
}

function updateOscFrequencies(glide) {
  if (!audio.ready) return;
  const n = audio.nodes;
  const t = audio.ctx.currentTime;
  const voct = currentPitchVolts();
  const midi1 = 60 + voct * 12 + state.switches.osc1Oct * 12 + state.knobs.osc1Coarse + state.knobs.osc1Fine / 100;
  const midi2 = 60 + voct * 12 + state.switches.osc2Oct * 12 + state.knobs.osc2Coarse + state.knobs.osc2Detune / 100;
  const tau = glide ? 0.06 : 0.008;
  n.osc1.frequency.setTargetAtTime(Math.max(20, midiToHz(midi1)), t, tau);
  n.osc2.frequency.setTargetAtTime(Math.max(20, midiToHz(midi2)), t, tau);
}

function readCv(id) {
  const analyser = audio.cvAnalysers[id];
  if (!analyser) return 0;
  const buf = audio.cvBuf;
  analyser.getFloatTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i];
  return sum / buf.length;
}

function peakCv(id) {
  const analyser = audio.cvAnalysers[id];
  if (!analyser) return 0;
  const buf = audio.cvBuf;
  analyser.getFloatTimeDomainData(buf);
  let p = 0;
  for (let i = 0; i < buf.length; i++) p = Math.max(p, Math.abs(buf[i]));
  return p;
}

function delayTimeSeconds() {
  if (state.switches.dlySync) {
    const beat = 60 / Math.max(40, state.knobs.bpm);
    return Math.min(1.4, beat * 0.5);
  }
  return state.knobs.dlyTime;
}

function cutoffHz() {
  let hz = state.knobs.vcfCutoff;
  if (audio.ready) {
    const cut = state.cables.some((c) => c.to === "vcf.cut") ? readCv("vcf.cut") : 0;
    const env = state.cables.some((c) => c.to === "vcf.env") ? readCv("vcf.env") : 0;
    const octaves = cut * state.knobs.vcfCvAmt * 2.4 + env * state.knobs.vcfEnvAmt * 2.8;
    if (Number.isFinite(octaves)) hz *= Math.pow(2, Math.max(-3.5, Math.min(3.5, octaves)));
  }
  if (!Number.isFinite(hz)) hz = 800;
  return Math.min(12000, Math.max(50, hz));
}

function lfoHz() {
  if (state.switches.lfoSync) {
    const beat = state.knobs.bpm / 60;
    return beat * Number(state.switches.lfoDiv || 2);
  }
  return state.knobs.lfoRate;
}

function updateImpulse(force) {
  if (!audio.ready) return;
  const now = performance.now();
  if (!force && now - audio.irTimer < 180) return;
  audio.irTimer = now;
  audio.nodes.convolver.buffer = makeImpulse(
    audio.ctx,
    state.knobs.revSize,
    state.knobs.revDecay,
    state.knobs.revTone,
    state.switches.revType
  );
}

function syncAudioParams() {
  if (!audio.ready) return;
  const n = audio.nodes;
  const t = audio.ctx.currentTime;
  const k = state.knobs;
  n.osc1Gain.gain.setTargetAtTime(k.osc1Lvl, t, 0.02);
  n.osc2Gain.gain.setTargetAtTime(k.osc2Lvl, t, 0.02);
  n.fmAmt.gain.setTargetAtTime(k.fmAmt * 90, t, 0.02);
  n.lfoDepth.gain.setTargetAtTime(k.lfoDepth, t, 0.02);
  n.lfo.frequency.setTargetAtTime(lfoHz(), t, 0.03);
  n.lfo.type = state.switches.lfoWave;
  n.noiseWhiteGain.gain.setTargetAtTime(k.noiseLvl, t, 0.02);
  n.noisePinkGain.gain.setTargetAtTime(k.noiseLvl * 0.9, t, 0.02);
  n.vcaCh1.gain.setTargetAtTime(k.vcaIn1, t, 0.02);
  n.vcaCh2.gain.setTargetAtTime(k.vcaIn2, t, 0.02);
  n.vcaRetG.gain.setTargetAtTime(0.42, t, 0.02);

  const mode = state.switches.vcfMode;
  const cutoff = cutoffHz();
  n.vcfPoles.forEach((f, i) => {
    if (mode === "highpass") f.type = "highpass";
    else if (mode === "bandpass") f.type = i < 2 ? "bandpass" : "lowpass";
    else f.type = "lowpass";
    const q = i === 0 ? 0.7 + k.vcfReso * 8.5 : 0.65 + k.vcfReso * 0.35;
    f.Q.setTargetAtTime(Math.min(12, q), t, 0.04);
    f.frequency.setTargetAtTime(cutoff, t, 0.035);
  });
  n.vcfDrive.curve = makeDriveCurve(k.vcfDrive);

  const dt = delayTimeSeconds();
  n.dlyL.delayTime.setTargetAtTime(dt, t, 0.04);
  n.dlyR.delayTime.setTargetAtTime(Math.min(1.45, dt * 1.07), t, 0.04);
  n.dlyFbL.gain.setTargetAtTime(k.dlyFdbk * 0.92, t, 0.03);
  n.dlyFbR.gain.setTargetAtTime(k.dlyFdbk * 0.88, t, 0.03);
  n.dlyDampL.frequency.setTargetAtTime(k.dlyDamp, t, 0.04);
  n.dlyDampR.frequency.setTargetAtTime(k.dlyDamp * 0.92, t, 0.04);
  n.dlyWetL.gain.setTargetAtTime(k.dlyMix, t, 0.03);
  n.dlyWetR.gain.setTargetAtTime(k.dlyMix, t, 0.03);
  n.dlyDry.gain.setTargetAtTime(1 - k.dlyMix * 0.35, t, 0.03);
  n.revWet.gain.setTargetAtTime(k.revMix, t, 0.03);
  n.revDryL.gain.setTargetAtTime(1 - k.revMix * 0.45, t, 0.03);
  n.revDryR.gain.setTargetAtTime(1 - k.revMix * 0.45, t, 0.03);
  n.revTone.frequency.setTargetAtTime(k.revTone, t, 0.04);

  n.masterGain.gain.setTargetAtTime(state.masterVol, t, 0.02);
  n.muteGain.gain.setTargetAtTime(state.muted ? 0 : 1, t, 0.015);
  updateOscFrequencies(false);
}

function disconnectCableLinks() {
  audio.cableLinks.forEach((link) => {
    try { link.from.disconnect(link.gain); } catch (_) {}
    try { link.gain.disconnect(); } catch (_) {}
    if (link.delay) {
      try { link.delay.disconnect(); } catch (_) {}
    }
  });
  audio.cableLinks = [];
}

function cableWouldCycle(fromId, toId) {
  const adj = {};
  state.cables.forEach((c) => {
    const a = JACK_MAP[c.from].mod;
    const b = JACK_MAP[c.to].mod;
    if (!adj[a]) adj[a] = [];
    adj[a].push(b);
  });
  const start = JACK_MAP[toId].mod;
  const goal = JACK_MAP[fromId].mod;
  const seen = new Set();
  const stack = [start];
  while (stack.length) {
    const m = stack.pop();
    if (m === goal) return true;
    if (seen.has(m)) continue;
    seen.add(m);
    (adj[m] || []).forEach((x) => stack.push(x));
  }
  return false;
}

function rewireAudioGraph() {
  if (!audio.ctx) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  disconnectCableLinks();
  state.cables.forEach((cable) => {
    const from = audio.jackNodes[cable.from];
    const to = audio.jackNodes[cable.to];
    if (!from || !to) return;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(1, t + 0.012);
    let delay = null;
    if (cable.protect) {
      delay = ctx.createDelay(0.01);
      delay.delayTime.value = 1 / ctx.sampleRate;
      from.connect(g);
      g.connect(delay);
      delay.connect(to);
    } else {
      from.connect(g);
      g.connect(to);
    }
    audio.cableLinks.push({ from, gain: g, delay, to });
  });
}

async function unlockAudio() {
  if (!audio.ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    audio.ctx = new AC();
    buildAudioGraph();
  }
  if (audio.ctx.state !== "running") {
    try { await audio.ctx.resume(); } catch (_) {}
  }
  audio.ready = audio.ctx.state === "running";
  const btn = document.getElementById("audio-btn");
  const icon = document.getElementById("audio-btn-icon");
  const text = document.getElementById("audio-btn-text");
  if (audio.ready) {
    btn.classList.add("live");
    icon.textContent = "■";
    text.textContent = "音频运行中";
    document.getElementById("engine-badge").textContent = "DSP LIVE";
    rewireAudioGraph();
    syncAudioParams();
  }
  return audio.ready;
}

function setConst(node, value, smooth) {
  if (!audio.ready || !node) return;
  const t = audio.ctx.currentTime;
  if (smooth) node.offset.setTargetAtTime(value, t, smooth);
  else node.offset.setValueAtTime(value, t);
}

function triggerEnvGate(on, manual) {
  state.envGate = !!on;
  if (manual) state.manualGate = !!on;
  if (on) state.envStage = "attack";
  else if (state.envStage !== "idle") state.envStage = "release";
}

function tickEnvelope(dt) {
  const a = Math.max(0.002, state.knobs.envA);
  const d = Math.max(0.02, state.knobs.envD);
  const s = state.knobs.envS;
  const r = Math.max(0.02, state.knobs.envR);
  if (state.envStage === "attack") {
    state.envValue += dt / a;
    if (state.envValue >= 1) {
      state.envValue = 1;
      state.envStage = "decay";
    }
  } else if (state.envStage === "decay") {
    state.envValue += (s - state.envValue) * Math.min(1, dt / d * 3.2);
    if (Math.abs(state.envValue - s) < 0.01) {
      state.envValue = s;
      state.envStage = "sustain";
    }
  } else if (state.envStage === "sustain") {
    state.envValue = s;
    if (!state.envGate) state.envStage = "release";
  } else if (state.envStage === "release") {
    state.envValue += (0 - state.envValue) * Math.min(1, dt / r * 3.2);
    if (state.envValue < 0.001) {
      state.envValue = 0;
      state.envStage = "idle";
    }
  }
  setConst(audio.nodes.envOut, state.envValue, 0.008);
  setConst(audio.nodes.envInv, 1 - state.envValue, 0.008);
}

function sampleHoldTick(dt) {
  const trigPatched = state.cables.some((c) => c.to === "noise.trig");
  let fire = false;
  if (trigPatched && audio.ready) {
    const p = peakCv("noise.trig");
    if (p > 0.45 && state.lastTrig <= 0.45) fire = true;
    state.lastTrig = p;
  } else {
    state.shClock = (state.shClock || 0) + dt * state.knobs.shRate;
    if (state.shClock >= 1) {
      state.shClock -= 1;
      fire = true;
    }
  }
  if (fire) {
    const srcPatched = state.cables.some((c) => c.to === "noise.in");
    const raw = srcPatched && audio.ready ? readCv("noise.in") : Math.random() * 2 - 1;
    state.shTarget = raw * state.knobs.shAmt;
    document.getElementById("sh-led").classList.add("pulse");
    setTimeout(() => document.getElementById("sh-led").classList.remove("pulse"), 80);
  }
  const slew = 0.02 + (1 - state.knobs.shSlew) * 0.55;
  state.shValue += (state.shTarget - state.shValue) * Math.min(1, dt / slew);
  setConst(audio.nodes.shOut, state.shValue, 0.01);
  const readout = document.getElementById("sh-readout");
  if (readout) readout.textContent = `${state.shValue >= 0 ? "+" : ""}${state.shValue.toFixed(2)}V`;
  const meter = document.getElementById("sh-meter");
  if (meter) {
    const lit = Math.round(((state.shValue + 1) / 2) * 10);
    [...meter.children].forEach((el, i) => el.classList.toggle("lit", i < lit));
  }
}

function tickControlSignals(dt) {
  if (!audio.ready) return;
  tickEnvelope(dt);
  sampleHoldTick(dt);

  const gatePatched = state.cables.some((c) => c.to === "env.gate");
  const seqGateHigh = !!(state.switches.seqRunning && state.seqGate > 0.5);
  const patchedGateHigh = gatePatched && peakCv("env.gate") > 0.28;
  const g = patchedGateHigh || seqGateHigh || state.manualGate || state.kbdHeld.size > 0;
  if (g !== state.envGate) triggerEnvGate(g, false);

  const cvPatched = state.cables.some((c) => c.to === "vca.cv");
  let cv = cvPatched ? Math.max(0, readCv("vca.cv")) : 0;
  if (state.cables.some((c) => c.from === "env.out" && c.to === "vca.cv")) {
    cv = Math.max(cv, state.envValue);
  }
  const amp = Math.min(1.2, state.knobs.vcaBias + (cvPatched ? cv * state.knobs.vcaCv : state.knobs.vcaCv * (state.envValue > 0.01 ? state.envValue : 0)));
  audio.nodes.vcaAmp.gain.setTargetAtTime(Math.max(0, amp), audio.ctx.currentTime, 0.012);

  const pwmCv = state.cables.some((c) => c.to === "vco.pwm") ? readCv("vco.pwm") : 0;
  const pwm = Math.min(0.9, Math.max(0.1, state.knobs.osc1Pwm + pwmCv * 0.35));
  if (state.switches.osc1Wave === "square" && Math.abs((state._lastPwm || 0) - pwm) > 0.02) {
    state._lastPwm = pwm;
    try { audio.nodes.osc1.setPeriodicWave(makePulseWave(audio.ctx, pwm)); } catch (_) {}
  }

  const slide = state.steps[state.currentStep] && state.steps[state.currentStep].s;
  updateOscFrequencies(!!slide);
  const hz = cutoffHz();
  audio.nodes.vcfPoles.forEach((f) => f.frequency.setTargetAtTime(hz, audio.ctx.currentTime, 0.03));

  const tCv = state.cables.some((c) => c.to === "fx.timeCv") ? readCv("fx.timeCv") : 0;
  if (Math.abs(tCv) > 0.01) {
    const dtm = Math.max(0.04, delayTimeSeconds() * (1 + tCv * 0.45));
    audio.nodes.dlyL.delayTime.setTargetAtTime(dtm, audio.ctx.currentTime, 0.05);
  }
  const mCv = state.cables.some((c) => c.to === "fx.mixCv") ? readCv("fx.mixCv") : 0;
  if (Math.abs(mCv) > 0.01) {
    audio.nodes.revWet.gain.setTargetAtTime(Math.min(1, Math.max(0, state.knobs.revMix + mCv * 0.4)), audio.ctx.currentTime, 0.05);
  }

  const lfoLed = document.getElementById("lfo-led");
  const lfoVis = 0.5 + 0.5 * Math.sin(state.simTime * lfoHz() * Math.PI * 2);
  lfoLed.style.opacity = String(0.35 + lfoVis * 0.65);
  lfoLed.classList.toggle("on", lfoVis > 0.45);

  document.getElementById("env-led").classList.toggle("on", state.envValue > 0.05);
  document.getElementById("vcf-led").classList.toggle("on", state.knobs.vcfReso > 0.7);
  document.getElementById("fx-led").classList.toggle("on", state.knobs.dlyMix + state.knobs.revMix > 0.2);
}
