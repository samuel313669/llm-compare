class KSStringVoice {
  constructor(maxLen = 4096) {
    this.buf = new Float32Array(maxLen);
    this.maxLen = maxLen;
    this.active = false;
    this.w = 0;
    this.delay = 100;
    this.baseFreq = 293.66;
    this.inst = 'guzheng';
    this.strIdx = 0;
    this.rho = 0.996;
    this.damp = 0.28;
    this.prevLp = 0;
    this.dcX = 0;
    this.dcY = 0;
    this.currentCents = 0;
    this.targetCents = 0;
    this.vibPhase = 0;
    this.vibDepth = 0;
    this.vibRate = 5.4;
    this.env = 0;
    this.age = 0;
    this.gain = 1;
    this.pickClick = 0;
    this.pickDecay = 0.95;
    this.fs = 48000;
    this.isHarmonic = false;
  }

  trigger({ freq, fs, velocity, pluckPos, inst, strIdx, harmonicNum = 1, initCents = 0, vibratoDepth = 0 }) {
    this.fs = fs || 48000;
    this.inst = inst;
    this.strIdx = strIdx;
    this.isHarmonic = harmonicNum > 1;
    const effFreq = Math.max(45, Math.min(3600, freq * (this.isHarmonic ? harmonicNum : 1)));
    this.baseFreq = effFreq;
    this.currentCents = initCents;
    this.targetCents = initCents;
    this.vibDepth = vibratoDepth;
    this.vibPhase = 0;
    this.vibRate = inst === 'guqin' ? 4.3 : 5.5;
    this.age = 0;
    this.w = 0;
    this.prevLp = 0;
    this.dcX = 0;
    this.dcY = 0;

    const vel = Math.max(0.12, Math.min(1, velocity || 0.78));
    const pPos = Math.max(0.06, Math.min(0.5, pluckPos || 0.28));
    const octRatio = Math.log2(effFreq / 73.42);
    let t60;
    if (inst === 'guzheng') {
      t60 = Math.max(1.6, Math.min(5.8, 5.5 - 0.8 * octRatio));
      this.damp = 0.15 + 0.36 * pPos + (1 - vel) * 0.12;
      this.gain = 0.54 * vel;
    } else if (inst === 'guqin') {
      t60 = this.isHarmonic ? Math.max(2.6, Math.min(6.8, 6.1 - 0.62 * octRatio))
                            : Math.max(1.9, Math.min(6.0, 5.7 - 0.7 * octRatio));
      this.damp = this.isHarmonic ? 0.11 : (0.34 + 0.30 * pPos + (1 - vel) * 0.14);
      this.gain = (this.isHarmonic ? 0.48 : 0.64) * vel;
    } else {
      t60 = Math.max(0.62, Math.min(2.4, 2.28 - 0.34 * octRatio));
      this.damp = 0.08 + 0.24 * pPos + (1 - vel) * 0.09;
      this.gain = 0.56 * vel;
    }
    if (this.isHarmonic) this.damp *= 0.62;
    this.damp = Math.max(0.05, Math.min(0.78, this.damp));
    this.rho = Math.min(0.9995, Math.pow(10, -3 / (effFreq * t60)));

    const idealLen = this.fs / effFreq;
    const L = Math.max(8, Math.min(this.maxLen - 8, Math.round(idealLen)));
    this.buf.fill(0);

    const raw = new Float32Array(L);
    let p0 = 0;
    let p1 = 0;
    const noiseMix = inst === 'pipa' ? 0.80 : (inst === 'guzheng' ? 0.60 : (this.isHarmonic ? 0.28 : 0.44));
    for (let i = 0; i < L; i++) {
      const white = Math.random() * 2 - 1;
      p0 = 0.70 * p0 + 0.30 * white;
      p1 = 0.48 * p1 + 0.52 * p0;
      const triPhase = i / L;
      const tri = triPhase < pPos ? (triPhase / pPos) : ((1 - triPhase) / (1 - pPos));
      const triBip = tri * 2 - 1;
      let excite;
      if (this.isHarmonic) {
        excite = Math.sin(2 * Math.PI * triPhase * harmonicNum) * 0.72 + p1 * noiseMix;
      } else {
        const nse = inst === 'pipa' ? white * 0.58 + p0 * 0.42 : p0 * 0.62 + p1 * 0.38;
        excite = nse * noiseMix + triBip * (1 - noiseMix);
      }
      raw[i] = excite * (0.55 + 0.45 * vel);
    }

    const combDelay = Math.max(1, Math.min(L - 1, Math.round(pPos * L)));
    let mean = 0;
    for (let i = 0; i < L; i++) {
      const src = this.isHarmonic ? raw[i] : (raw[i] - 0.86 * raw[(i - combDelay + L) % L]);
      this.buf[i] = src;
      mean += src;
    }
    mean /= L;
    let maxAbs = 0.001;
    for (let i = 0; i < L; i++) {
      this.buf[i] -= mean;
      const a = Math.abs(this.buf[i]);
      if (a > maxAbs) maxAbs = a;
    }
    const preSmooth = inst === 'guqin' && !this.isHarmonic ? 2 : (inst === 'guzheng' ? 1 : 0);
    for (let pass = 0; pass < preSmooth; pass++) {
      let prev = this.buf[L - 1];
      for (let i = 0; i < L; i++) {
        const cur = this.buf[i];
        this.buf[i] = 0.66 * cur + 0.34 * prev;
        prev = cur;
      }
    }
    const norm = 0.90 / maxAbs;
    for (let i = 0; i < L; i++) this.buf[i] *= norm;

    this.delay = Math.max(3, this.fs / effFreq - this.damp);
    this.w = L % this.maxLen;
    this.pickClick = (inst === 'pipa' ? 0.20 : (inst === 'guzheng' ? 0.10 : 0.035)) * vel * (this.isHarmonic ? 0.18 : 1);
    this.pickDecay = Math.exp(-1 / (this.fs * (inst === 'pipa' ? 0.0030 : 0.0044)));
    this.env = 1;
    this.active = true;
  }

  nextSample(smoothCoef) {
    if (!this.active) return 0;
    this.currentCents += (this.targetCents - this.currentCents) * smoothCoef;
    let cents = this.currentCents;
    if (this.vibDepth > 0.5) {
      this.vibPhase += (2 * Math.PI * this.vibRate) / this.fs;
      if (this.vibPhase > 6.2831853) this.vibPhase -= 6.2831853;
      cents += Math.sin(this.vibPhase) * this.vibDepth;
    }
    const instFreq = Math.max(40, Math.min(4800, this.baseFreq * Math.pow(2, cents / 1200)));
    let delay = this.fs / instFreq - this.damp;
    if (delay < 3) delay = 3;
    if (delay > this.maxLen - 5) delay = this.maxLen - 5;
    this.delay += (delay - this.delay) * 0.18;

    const r = this.w - this.delay;
    let i0 = Math.floor(r);
    const f = r - i0;
    const n = this.maxLen;
    i0 = ((i0 % n) + n) % n;
    const i1 = (i0 + 1) % n;
    const delayed = this.buf[i0] * (1 - f) + this.buf[i1] * f;

    const lp = (1 - this.damp) * delayed + this.damp * this.prevLp;
    this.prevLp = lp;
    const outLoop = lp * this.rho;
    this.buf[this.w] = outLoop;
    this.w = (this.w + 1) % n;

    let sample = outLoop;
    if (this.pickClick > 0.0005) {
      sample += (Math.random() * 2 - 1) * this.pickClick;
      this.pickClick *= this.pickDecay;
    }
    const dcOut = sample - this.dcX + 0.995 * this.dcY;
    this.dcX = sample;
    this.dcY = dcOut;
    const finalOut = dcOut * this.gain;
    const absOut = Math.abs(finalOut);
    this.env = absOut > this.env ? absOut : this.env * 0.99915;
    this.age++;
    if (this.age > 2800 && this.env < 0.00032) {
      this.active = false;
      this.env = 0;
    }
    return finalOut;
  }
}

class GuZhengAudioEngine {
  constructor(maxVoices = 24) {
    this.voices = Array.from({ length: maxVoices }, () => new KSStringVoice(4096));
    this.ctx = null;
    this.scriptNode = null;
    this.masterGain = null;
    this.bodyFilters = [];
    this.bodyMix = null;
    this.analyser = null;
    this.muted = false;
    this.unlocked = false;
    this.currentInst = 'guzheng';
    this.fs = 48000;
    this.waveRing = new Float32Array(256);
    this.waveIdx = 0;
    this.rmsEnergy = 0;
    this.peakAmp = 0;
    this.activeCount = 0;
    this.lastTickMs = performance.now();
    this.totalPlucks = 0;
    this.analyserBuf = new Float32Array(256);
    this.audioCallbackHits = 0;
  }

  ensureAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    if (!this.ctx) {
      this.ctx = new AC();
      this.fs = this.ctx.sampleRate || 48000;
      this.scriptNode = this.ctx.createScriptProcessor(1024, 0, 1);
      this.scriptNode.onaudioprocess = (e) => {
        this.audioCallbackHits++;
        this.renderBlock(e.outputBuffer.getChannelData(0));
      };

      const split = this.ctx.createGain();
      split.gain.value = 1;
      this.bodyFilters = [0, 1, 2].map(() => this.ctx.createBiquadFilter());
      this.bodyMix = this.ctx.createGain();
      this.bodyMix.gain.value = 0.72;
      const dry = this.ctx.createGain();
      dry.gain.value = 0.42;

      const wetGain = this.ctx.createGain();
      wetGain.gain.value = 0.16;
      const dly1 = this.ctx.createDelay(0.25);
      dly1.delayTime.value = 0.041;
      const dly2 = this.ctx.createDelay(0.25);
      dly2.delayTime.value = 0.069;
      const fb1 = this.ctx.createGain();
      fb1.gain.value = 0.32;
      const fb2 = this.ctx.createGain();
      fb2.gain.value = 0.28;
      const dampRv = this.ctx.createBiquadFilter();
      dampRv.type = 'lowpass';
      dampRv.frequency.value = 2500;

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -11;
      comp.knee.value = 16;
      comp.ratio.value = 3.4;
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.84;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;

      this.scriptNode.connect(split);
      split.connect(dry);
      this.bodyFilters.forEach((f) => {
        split.connect(f);
        f.connect(this.bodyMix);
      });
      dry.connect(comp);
      this.bodyMix.connect(comp);

      this.bodyMix.connect(dly1);
      this.bodyMix.connect(dly2);
      dly1.connect(dampRv);
      dly2.connect(dampRv);
      dampRv.connect(fb1);
      fb1.connect(dly2);
      dampRv.connect(fb2);
      fb2.connect(dly1);
      dampRv.connect(wetGain);
      wetGain.connect(comp);

      comp.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.applyInstrumentResonance(this.currentInst);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        this.unlocked = this.ctx.state === 'running';
        if (typeof updateAudioUI === 'function') updateAudioUI();
      }).catch(() => {});
    } else if (this.ctx.state === 'running') {
      this.unlocked = true;
    }
    if (typeof updateAudioUI === 'function') updateAudioUI();
    return true;
  }

  applyInstrumentResonance(inst) {
    this.currentInst = inst;
    if (!this.ctx || !this.bodyFilters.length) return;
    const now = this.ctx.currentTime;
    const profiles = {
      guzheng: [
        { type: 'peaking', freq: 148, q: 2.1, gain: 5.0 },
        { type: 'peaking', freq: 355, q: 1.7, gain: 3.6 },
        { type: 'peaking', freq: 1240, q: 1.5, gain: 3.1 }
      ],
      guqin: [
        { type: 'peaking', freq: 98, q: 2.5, gain: 6.4 },
        { type: 'peaking', freq: 238, q: 1.7, gain: 4.5 },
        { type: 'peaking', freq: 640, q: 2.0, gain: 2.1 }
      ],
      pipa: [
        { type: 'peaking', freq: 270, q: 2.2, gain: 3.7 },
        { type: 'peaking', freq: 960, q: 2.5, gain: 4.9 },
        { type: 'peaking', freq: 2280, q: 1.9, gain: 4.7 }
      ]
    };
    const cfg = profiles[inst] || profiles.guzheng;
    cfg.forEach((p, idx) => {
      const f = this.bodyFilters[idx];
      f.type = p.type;
      f.frequency.setTargetAtTime(p.freq, now, 0.03);
      f.Q.setTargetAtTime(p.q, now, 0.03);
      f.gain.setTargetAtTime(p.gain, now, 0.03);
    });
  }

  setMuted(m) {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.84, this.ctx.currentTime, 0.02);
    }
    if (typeof updateAudioUI === 'function') updateAudioUI();
  }

  pluck(params) {
    this.ensureAudio();
    let voice = this.voices.find((v) => !v.active);
    if (!voice) voice = this.voices.find((v) => v.strIdx === params.strIdx && v.inst === params.inst);
    if (!voice) voice = this.voices.reduce((best, cur) => (cur.env < best.env ? cur : best), this.voices[0]);
    voice.trigger({ ...params, fs: this.fs });
    this.totalPlucks++;
    return voice;
  }

  setStringBend(strIdx, cents, vibratoDepth = 0) {
    for (let i = 0; i < this.voices.length; i++) {
      const v = this.voices[i];
      if (v.active && v.strIdx === strIdx) {
        v.targetCents = cents;
        v.vibDepth = vibratoDepth;
      }
    }
  }

  renderBlock(out) {
    const len = out.length;
    const smoothCoef = 1 - Math.exp(-1 / (this.fs * 0.008));
    let sumSq = 0;
    let peak = 0;
    let act = 0;
    for (let i = 0; i < this.voices.length; i++) if (this.voices[i].active) act++;
    for (let n = 0; n < len; n++) {
      let s = 0;
      for (let i = 0; i < this.voices.length; i++) {
        if (this.voices[i].active) s += this.voices[i].nextSample(smoothCoef);
      }
      if (s > 0.72 || s < -0.72) s = Math.tanh(s);
      out[n] = s;
      sumSq += s * s;
      const a = Math.abs(s);
      if (a > peak) peak = a;
      if ((n & 3) === 0) {
        this.waveRing[this.waveIdx] = s;
        this.waveIdx = (this.waveIdx + 1) & 255;
      }
    }
    this.rmsEnergy = Math.sqrt(sumSq / Math.max(1, len));
    this.peakAmp = peak;
    this.activeCount = act;
  }

  pumpIfSilent() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTickMs) / 1000);
    this.lastTickMs = now;
    if (!this.ctx || this.ctx.state !== 'running' || this.audioCallbackHits === 0) {
      const samples = Math.max(64, Math.min(1024, Math.round(dt * this.fs) || 256));
      this.renderBlock(new Float32Array(samples));
    } else {
      let act = 0;
      for (let i = 0; i < this.voices.length; i++) if (this.voices[i].active) act++;
      this.activeCount = act;
    }
  }

  getOscData(dest) {
    if (this.analyser && this.ctx && this.ctx.state === 'running' && this.audioCallbackHits > 0) {
      this.analyser.getFloatTimeDomainData(this.analyserBuf);
      let maxAbs = 0;
      for (let i = 0; i < dest.length; i++) {
        const val = this.analyserBuf[i % this.analyserBuf.length];
        dest[i] = val;
        const a = Math.abs(val);
        if (a > maxAbs) maxAbs = a;
      }
      if (maxAbs > 0.0005) return;
    }
    for (let i = 0; i < dest.length; i++) dest[i] = this.waveRing[(this.waveIdx + i * 2) & 255];
  }
}
