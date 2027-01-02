(function (global) {
  "use strict";
  const BV = global.BV;

  const fft = BV.fft = {
    freq: null,
    time: null,
    smooth: null,
    mirror: null,
    bassHist: [],
    fluxHist: [],
    lastBass: 0,
    prevBass: 0,
    lastBeatAt: 0,
    beat: false,
    beatCount: 0,
    bass: 0,
    mid: 0,
    high: 0,
    energy: 0
  };

  function binHz() {
    const ac = BV.audio && BV.audio.ctx;
    const analyser = BV.getAnalyser && BV.getAnalyser();
    if (!ac || !analyser) return 22050 / 1024;
    return (ac.sampleRate / 2) / analyser.frequencyBinCount;
  }

  function bandEnergy(freq, hz0, hz1) {
    const step = binHz();
    const i0 = Math.max(1, Math.floor(hz0 / step));
    const i1 = Math.min(freq.length - 1, Math.ceil(hz1 / step));
    let sum = 0;
    let n = 0;
    for (let i = i0; i <= i1; i++) {
      sum += freq[i];
      n++;
    }
    return n ? (sum / n) / 255 : 0;
  }

  BV.analyzeFrame = function () {
    const analyser = BV.getAnalyser && BV.getAnalyser();
    fft.beat = false;
    if (!analyser) {
      return fft;
    }
    const bins = analyser.frequencyBinCount;
    if (!fft.freq || fft.freq.length !== bins) {
      fft.freq = new Uint8Array(bins);
      fft.time = new Uint8Array(analyser.fftSize);
      fft.smooth = new Float32Array(bins);
      fft.mirror = new Float32Array(bins);
    }
    analyser.smoothingTimeConstant = BV.state.smoothness;
    analyser.getByteFrequencyData(fft.freq);
    analyser.getByteTimeDomainData(fft.time);

    const sm = BV.state.smoothness;
    for (let i = 0; i < bins; i++) {
      const v = fft.freq[i] / 255;
      fft.smooth[i] = fft.smooth[i] * sm + v * (1 - sm);
    }
    const half = Math.floor(bins / 2);
    for (let i = 0; i < bins; i++) {
      const src = i < half ? i : bins - 1 - i;
      const left = fft.smooth[src];
      const right = fft.smooth[Math.min(bins - 1, src + 1)];
      fft.mirror[i] = left * 0.65 + right * 0.35;
    }

    fft.bass = bandEnergy(fft.freq, 20, 160);
    fft.mid = bandEnergy(fft.freq, 160, 2000);
    fft.high = bandEnergy(fft.freq, 2000, 12000);
    fft.energy = fft.bass * 0.55 + fft.mid * 0.3 + fft.high * 0.15;

    fft.bassHist.push(fft.bass);
    if (fft.bassHist.length > 32) fft.bassHist.shift();
    const flux = Math.max(0, fft.bass - fft.lastBass);
    fft.fluxHist.push(flux);
    if (fft.fluxHist.length > 32) fft.fluxHist.shift();
    let avg = 0;
    let avgFlux = 0;
    for (let i = 0; i < fft.bassHist.length; i++) avg += fft.bassHist[i];
    for (let i = 0; i < fft.fluxHist.length; i++) avgFlux += fft.fluxHist[i];
    avg /= Math.max(1, fft.bassHist.length);
    avgFlux /= Math.max(1, fft.fluxHist.length);
    let varSum = 0;
    for (let i = 0; i < fft.fluxHist.length; i++) {
      const d = fft.fluxHist[i] - avgFlux;
      varSum += d * d;
    }
    const stdFlux = Math.sqrt(varSum / Math.max(1, fft.fluxHist.length));
    const fluxThreshold = Math.max(0.04, avgFlux * 1.55 + stdFlux * 1.05);
    const peak = fft.lastBass >= fft.prevBass && fft.lastBass > fft.bass && fft.lastBass > avg * 1.1;
    const onset = flux > fluxThreshold && fft.bass > Math.max(0.1, avg * 1.02);
    const now = performance.now();
    const minGap = Math.max(180, 60000 / Math.max(60, BV.currentBpm()) * 0.42);
    if (BV.state.playing && fft.bassHist.length > 8 && (peak || onset) && now - fft.lastBeatAt > minGap) {
      fft.beat = true;
      fft.beatCount += 1;
      fft.lastBeatAt = now;
      BV.state.beatFlash = 1;
    } else {
      BV.state.beatFlash *= 0.82;
    }
    fft.prevBass = fft.lastBass;
    fft.lastBass = fft.bass;
    return fft;
  };

  BV.getSpectrum = function () {
    return {
      freq: fft.freq ? Array.from(fft.freq) : [],
      smooth: fft.smooth ? Array.from(fft.smooth) : [],
      mirror: fft.mirror ? Array.from(fft.mirror) : [],
      time: fft.time ? Array.from(fft.time) : []
    };
  };

  BV.getBands = function () {
    return { bass: fft.bass, mid: fft.mid, high: fft.high, energy: fft.energy };
  };

  BV.getBeat = function () {
    return {
      beat: !!fft.beat,
      count: fft.beatCount,
      flash: BV.state.beatFlash,
      bass: fft.bass,
      lastBeatAt: fft.lastBeatAt
    };
  };
})(window);
