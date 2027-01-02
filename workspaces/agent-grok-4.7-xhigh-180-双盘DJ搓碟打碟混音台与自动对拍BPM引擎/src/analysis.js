(function (root) {
  'use strict';

  var MIN_BPM = 70;
  var MAX_BPM = 180;
  var MIN_PEAK_BINS = 512;
  var LOW_HZ = 220;
  var MID_HZ = 3800;
  var ONSET_TARGET_SR = 11025;
  var FFT_SIZE = 512;
  var FFT_HOP = 128;

  var COL_LOW = [255, 86, 38];
  var COL_MID = [92, 214, 78];
  var COL_MID_AMBER = [232, 176, 52];
  var COL_HIGH = [46, 214, 230];
  var COL_BG = '#07090d';
  var COL_GRID = 'rgba(180, 210, 230, 0.18)';
  var COL_BAR = 'rgba(210, 230, 255, 0.38)';
  var COL_PLAYHEAD = '#f4fbff';

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function safeDuration(buffer) {
    if (!buffer) return 0;
    if (isFiniteNumber(buffer.duration) && buffer.duration > 0) return buffer.duration;
    var sr = buffer.sampleRate || 44100;
    var len = buffer.length || 0;
    return sr > 0 ? len / sr : 0;
  }

  function mixToMono(buffer) {
    var length = buffer && buffer.length ? buffer.length | 0 : 0;
    var channels = buffer && buffer.numberOfChannels ? buffer.numberOfChannels | 0 : 0;
    var mono = new Float32Array(Math.max(0, length));
    if (!length || !channels || typeof buffer.getChannelData !== 'function') {
      return mono;
    }
    var c, i, data, inv;
    if (channels === 1) {
      data = buffer.getChannelData(0);
      mono.set(data.subarray ? data.subarray(0, length) : data);
      return mono;
    }
    inv = 1 / channels;
    for (c = 0; c < channels; c++) {
      data = buffer.getChannelData(c);
      for (i = 0; i < length; i++) {
        mono[i] += data[i] * inv;
      }
    }
    return mono;
  }

  function makeBiquad(type, freq, sampleRate, q) {
    var nyquist = sampleRate * 0.5;
    var f = clamp(freq, 10, nyquist * 0.92);
    var w0 = (2 * Math.PI * f) / sampleRate;
    var cosw = Math.cos(w0);
    var sinw = Math.sin(w0);
    var alpha = sinw / (2 * (q || 0.707));
    var b0, b1, b2, a0, a1, a2;
    if (type === 'highpass') {
      b0 = (1 + cosw) / 2;
      b1 = -(1 + cosw);
      b2 = (1 + cosw) / 2;
    } else {
      b0 = (1 - cosw) / 2;
      b1 = 1 - cosw;
      b2 = (1 - cosw) / 2;
    }
    a0 = 1 + alpha;
    a1 = -2 * cosw;
    a2 = 1 - alpha;
    return {
      b0: b0 / a0,
      b1: b1 / a0,
      b2: b2 / a0,
      a1: a1 / a0,
      a2: a2 / a0,
      x1: 0,
      x2: 0,
      y1: 0,
      y2: 0
    };
  }

  function biquadStep(f, x) {
    var y = f.b0 * x + f.b1 * f.x1 + f.b2 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2;
    f.x2 = f.x1;
    f.x1 = x;
    f.y2 = f.y1;
    f.y1 = y;
    return y;
  }

  function chooseBinCount(duration, length) {
    var byTime = Math.round(Math.max(duration, 0) * 160);
    var byLen = Math.round(Math.max(length, 0) / 256);
    var bins = Math.max(MIN_PEAK_BINS, byTime, byLen);
    if (bins > 8192) bins = 8192;
    if (bins < MIN_PEAK_BINS) bins = MIN_PEAK_BINS;
    return bins;
  }

  function normalizeArray(arr) {
    var i, m = 0, n = arr.length, v;
    for (i = 0; i < n; i++) {
      v = arr[i];
      if (v > m) m = v;
    }
    if (m <= 1e-12) {
      for (i = 0; i < n; i++) arr[i] = 0;
      return arr;
    }
    m = 1 / m;
    for (i = 0; i < n; i++) {
      arr[i] = clamp(arr[i] * m, 0, 1);
    }
    return arr;
  }

  function extractPeaksAndBands(mono, sampleRate, duration) {
    var bins = chooseBinCount(duration, mono.length);
    var peaks = new Float32Array(bins);
    var low = new Float32Array(bins);
    var mid = new Float32Array(bins);
    var high = new Float32Array(bins);
    var counts = new Float32Array(bins);
    var sr = sampleRate > 0 ? sampleRate : 44100;
    var lp1 = makeBiquad('lowpass', LOW_HZ, sr, 0.707);
    var lp2 = makeBiquad('lowpass', LOW_HZ, sr, 0.707);
    var hpMid1 = makeBiquad('highpass', LOW_HZ, sr, 0.707);
    var hpMid2 = makeBiquad('highpass', LOW_HZ, sr, 0.707);
    var lpMid1 = makeBiquad('lowpass', MID_HZ, sr, 0.707);
    var lpMid2 = makeBiquad('lowpass', MID_HZ, sr, 0.707);
    var hpHi1 = makeBiquad('highpass', MID_HZ, sr, 0.707);
    var hpHi2 = makeBiquad('highpass', MID_HZ, sr, 0.707);
    var n = mono.length;
    var i, x, lo, md, hi, bin, absx, scale;

    if (!n) {
      return { peaks: peaks, low: low, mid: mid, high: high };
    }

    scale = bins / n;
    for (i = 0; i < n; i++) {
      x = mono[i];
      absx = x < 0 ? -x : x;
      lo = biquadStep(lp2, biquadStep(lp1, x));
      md = biquadStep(lpMid2, biquadStep(lpMid1, biquadStep(hpMid2, biquadStep(hpMid1, x))));
      hi = biquadStep(hpHi2, biquadStep(hpHi1, x));
      bin = (i * scale) | 0;
      if (bin >= bins) bin = bins - 1;
      if (absx > peaks[bin]) peaks[bin] = absx;
      low[bin] += lo * lo;
      mid[bin] += md * md;
      high[bin] += hi * hi;
      counts[bin] += 1;
    }

    for (i = 0; i < bins; i++) {
      if (counts[i] > 0) {
        low[i] = Math.sqrt(low[i] / counts[i]);
        mid[i] = Math.sqrt(mid[i] / counts[i]);
        high[i] = Math.sqrt(high[i] / counts[i]);
      }
    }

    normalizeArray(peaks);
    normalizeArray(low);
    normalizeArray(mid);
    normalizeArray(high);
    return { peaks: peaks, low: low, mid: mid, high: high };
  }

  function downsampleAverage(mono, sampleRate, targetRate) {
    var sr = sampleRate > 0 ? sampleRate : 44100;
    if (sr <= targetRate * 1.05) {
      return { data: mono, sampleRate: sr };
    }
    var ratio = sr / targetRate;
    var n = Math.max(1, Math.floor(mono.length / ratio));
    var out = new Float32Array(n);
    var i, j, start, end, sum, count;
    for (i = 0; i < n; i++) {
      start = Math.floor(i * ratio);
      end = Math.floor((i + 1) * ratio);
      if (end > mono.length) end = mono.length;
      if (end <= start) end = Math.min(mono.length, start + 1);
      sum = 0;
      count = 0;
      for (j = start; j < end; j++) {
        sum += mono[j];
        count++;
      }
      out[i] = count ? sum / count : 0;
    }
    return { data: out, sampleRate: sr / ratio };
  }

  function hannWindow(n) {
    var w = new Float32Array(n);
    var i, denom = n > 1 ? n - 1 : 1;
    for (i = 0; i < n; i++) {
      w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / denom));
    }
    return w;
  }

  function fftRadix2(re, im) {
    var n = re.length;
    var i, j, k, bit, tRe, tIm, size, half, step;
    var angle, wRe, wIm, uRe, uIm, vRe, vIm, even, odd;

    j = 0;
    for (i = 0; i < n; i++) {
      if (i < j) {
        tRe = re[i];
        re[i] = re[j];
        re[j] = tRe;
        tIm = im[i];
        im[i] = im[j];
        im[j] = tIm;
      }
      bit = n >> 1;
      while (bit >= 1 && j >= bit) {
        j -= bit;
        bit >>= 1;
      }
      j += bit;
    }

    for (size = 2; size <= n; size <<= 1) {
      half = size >> 1;
      step = (2 * Math.PI) / size;
      for (i = 0; i < n; i += size) {
        for (k = 0; k < half; k++) {
          angle = step * k;
          wRe = Math.cos(angle);
          wIm = -Math.sin(angle);
          even = i + k;
          odd = even + half;
          uRe = re[even];
          uIm = im[even];
          vRe = re[odd] * wRe - im[odd] * wIm;
          vIm = re[odd] * wIm + im[odd] * wRe;
          re[even] = uRe + vRe;
          im[even] = uIm + vIm;
          re[odd] = uRe - vRe;
          im[odd] = uIm - vIm;
        }
      }
    }
  }

  function interpolate(arr, index) {
    var n = arr.length;
    if (n === 0) return 0;
    if (index <= 0) return arr[0];
    if (index >= n - 1) return arr[n - 1];
    var i = index | 0;
    var f = index - i;
    return arr[i] * (1 - f) + arr[i + 1] * f;
  }

  function movingAverage(src, radius) {
    var n = src.length;
    var out = new Float32Array(n);
    var i, j, a, b, sum, count;
    for (i = 0; i < n; i++) {
      a = i - radius;
      b = i + radius;
      if (a < 0) a = 0;
      if (b >= n) b = n - 1;
      sum = 0;
      count = 0;
      for (j = a; j <= b; j++) {
        sum += src[j];
        count++;
      }
      out[i] = count ? sum / count : 0;
    }
    return out;
  }

  function buildOnsetEnvelope(mono, sampleRate) {
    var ds = downsampleAverage(mono, sampleRate, ONSET_TARGET_SR);
    var data = ds.data;
    var sr = ds.sampleRate;
    var n = data.length;
    var hop = FFT_HOP;
    var fftSize = FFT_SIZE;
    var frames = n > fftSize ? Math.floor((n - fftSize) / hop) + 1 : 1;
    var onset = new Float32Array(Math.max(1, frames));
    var window = hannWindow(fftSize);
    var re = new Float32Array(fftSize);
    var im = new Float32Array(fftSize);
    var mag = new Float32Array(fftSize >> 1);
    var prev = new Float32Array(fftSize >> 1);
    var lp1 = makeBiquad('lowpass', 180, sr, 0.707);
    var lp2 = makeBiquad('lowpass', 180, sr, 0.707);
    var lowEnergy = new Float32Array(Math.max(1, frames));
    var fullEnergy = new Float32Array(Math.max(1, frames));
    var i, k, f, start, x, eLow, eFull, flux, lowFlux, fullFlux, bins, weight, mean, env;
    var hopSec = hop / sr;
    var half = fftSize >> 1;
    var lowBinMax = Math.max(2, Math.round((220 / sr) * fftSize));
    var highBinMin = Math.min(half - 1, Math.round((4000 / sr) * fftSize));

    if (n < 8) {
      return { onset: onset, hopSec: hopSec || 0.01, duration: n / sr };
    }

    for (f = 0; f < frames; f++) {
      start = f * hop;
      eLow = 0;
      eFull = 0;
      for (i = 0; i < fftSize; i++) {
        x = start + i < n ? data[start + i] : 0;
        re[i] = x * window[i];
        im[i] = 0;
        eFull += x * x;
        x = biquadStep(lp2, biquadStep(lp1, start + i < n ? data[start + i] : 0));
        eLow += x * x;
      }
      fftRadix2(re, im);
      flux = 0;
      bins = 0;
      for (k = 1; k < half; k++) {
        mag[k] = Math.log(1 + Math.sqrt(re[k] * re[k] + im[k] * im[k]));
        if (f > 0) {
          weight = 1;
          if (k <= lowBinMax) weight = 2.4;
          else if (k >= highBinMin) weight = 1.15;
          flux += Math.max(0, mag[k] - prev[k]) * weight;
          bins += weight;
        }
        prev[k] = mag[k];
      }
      onset[f] = bins ? flux / bins : 0;
      lowEnergy[f] = Math.sqrt(eLow / fftSize);
      fullEnergy[f] = Math.sqrt(eFull / fftSize);
    }

    onset[0] = lowEnergy[0] * 1.6 + fullEnergy[0] * 0.5;
    for (f = 1; f < frames; f++) {
      lowFlux = Math.max(0, lowEnergy[f] - lowEnergy[f - 1]);
      fullFlux = Math.max(0, fullEnergy[f] - fullEnergy[f - 1]);
      onset[f] = onset[f] * 0.55 + lowFlux * 1.35 + fullFlux * 0.35;
    }

    env = movingAverage(onset, 1);
    mean = movingAverage(env, 8);
    for (f = 0; f < frames; f++) {
      env[f] = Math.max(0, env[f] - mean[f] * 0.85);
    }
    normalizeArray(env);
    return {
      onset: env,
      hopSec: hopSec,
      duration: n / sr
    };
  }

  function autocorrelate(onset, maxLag) {
    var n = onset.length;
    var acf = new Float32Array(maxLag + 1);
    var lag, i, sum, count, mean = 0;
    for (i = 0; i < n; i++) mean += onset[i];
    mean /= Math.max(1, n);
    for (lag = 0; lag <= maxLag; lag++) {
      sum = 0;
      count = 0;
      for (i = 0; i + lag < n; i++) {
        sum += (onset[i] - mean) * (onset[i + lag] - mean);
        count++;
      }
      acf[lag] = count ? sum / count : 0;
    }
    if (acf[0] > 1e-12) {
      for (lag = 0; lag <= maxLag; lag++) acf[lag] /= acf[0];
    }
    return acf;
  }

  function combPhaseScore(onset, hopSec, bpm, phaseSec) {
    var period = 60 / bpm;
    var duration = onset.length * hopSec;
    var t, score = 0, count = 0, idx;
    if (period <= 0 || hopSec <= 0) return 0;
    t = phaseSec;
    while (t < 0) t += period;
    for (; t < duration; t += period) {
      idx = t / hopSec;
      score += interpolate(onset, idx);
      count++;
    }
    if (!count) return 0;
    return (score / count) * 0.4 + (score / Math.max(duration, 0.001)) * 0.6;
  }

  function collectOnsetPeaks(onset, hopSec) {
    var peaks = [];
    var i, peak = 0, thresh, minDist, lastT = -1;
    for (i = 0; i < onset.length; i++) {
      if (onset[i] > peak) peak = onset[i];
    }
    if (peak < 0.08) return peaks;
    thresh = Math.max(0.16, peak * 0.28);
    minDist = 0.07;
    for (i = 1; i < onset.length - 1; i++) {
      if (onset[i] >= thresh && onset[i] >= onset[i - 1] && onset[i] >= onset[i + 1]) {
        if (lastT >= 0 && i * hopSec - lastT < minDist) {
          if (onset[i] > peaks[peaks.length - 1].w) {
            peaks[peaks.length - 1] = { t: i * hopSec, w: onset[i] };
            lastT = i * hopSec;
          }
        } else {
          peaks.push({ t: i * hopSec, w: onset[i] });
          lastT = i * hopSec;
        }
      }
    }
    return peaks;
  }

  function gridFitScore(peaks, bpm, phase, duration) {
    var period = 60 / bpm;
    var i, p, k, gridT, dist, hitW = 0, totalW = 0, beats = 0, beatHits = 0, t, nearest;
    var tol = 0.042;
    if (!peaks.length || !(period > 0)) return 0;
    for (i = 0; i < peaks.length; i++) {
      p = peaks[i];
      totalW += p.w;
      k = Math.round((p.t - phase) / period);
      gridT = phase + k * period;
      dist = Math.abs(p.t - gridT);
      if (dist <= tol) hitW += p.w * (1 - dist / tol);
    }
    t = phase;
    while (t < 0) t += period;
    for (; t < duration; t += period) {
      beats++;
      nearest = 1e9;
      for (i = 0; i < peaks.length; i++) {
        dist = Math.abs(peaks[i].t - t);
        if (dist < nearest) nearest = dist;
        if (peaks[i].t > t + tol) break;
      }
      if (nearest <= tol) beatHits++;
    }
    if (totalW <= 1e-9 || !beats) return 0;
    var recall = hitW / totalW;
    var precision = beatHits / beats;
    if (recall + precision <= 1e-9) return 0;
    return (2 * recall * precision) / (recall + precision);
  }

  function bestPhase(onset, hopSec, bpm) {
    var period = 60 / bpm;
    var steps = 48;
    var i, phase, score, best = 0, bestScore = -1, refined, rScore;
    if (period <= 0) return { phase: 0, score: 0 };
    for (i = 0; i < steps; i++) {
      phase = (i / steps) * period;
      score = combPhaseScore(onset, hopSec, bpm, phase);
      if (score > bestScore) {
        bestScore = score;
        best = phase;
      }
    }
    for (i = -4; i <= 4; i++) {
      refined = best + (i / steps) * period * 0.35;
      while (refined < 0) refined += period;
      while (refined >= period) refined -= period;
      rScore = combPhaseScore(onset, hopSec, bpm, refined);
      if (rScore > bestScore) {
        bestScore = rScore;
        best = refined;
      }
    }
    return { phase: best, score: bestScore };
  }

  function offbeatScore(onset, hopSec, bpm, phase) {
    return combPhaseScore(onset, hopSec, bpm, phase + 30 / bpm);
  }

  function tempoPrior(bpm) {
    var x = Math.log(bpm / 122) / 0.62;
    return Math.exp(-0.5 * x * x);
  }

  function scoreTempo(onset, hopSec, acf, bpm, peaks) {
    var lag = 60 / bpm / hopSec;
    var acfVal, harm, phaseInfo, contrast, comb, prior, fit, duration;
    if (lag < 2 || lag >= acf.length - 2) return 0;
    acfVal = interpolate(acf, lag);
    harm = acfVal;
    if (lag * 2 < acf.length - 1) harm += 0.5 * interpolate(acf, lag * 2);
    if (lag * 3 < acf.length - 1) harm += 0.25 * interpolate(acf, lag * 3);
    if (lag * 0.5 >= 2) harm += 0.2 * interpolate(acf, lag * 0.5);
    phaseInfo = bestPhase(onset, hopSec, bpm);
    comb = phaseInfo.score;
    contrast = comb / (offbeatScore(onset, hopSec, bpm, phaseInfo.phase) + 0.04);
    prior = 0.78 + 0.22 * tempoPrior(bpm);
    duration = onset.length * hopSec;
    fit = peaks && peaks.length ? gridFitScore(peaks, bpm, phaseInfo.phase, duration) : 0;
    return (Math.max(0, harm) * 0.4 + comb * 0.7 + fit * 1.15) * (0.7 + 0.3 * clamp(contrast, 0.4, 2.2)) * prior;
  }

  function parabolicPeak(y0, y1, y2) {
    var denom = y0 - 2 * y1 + y2;
    if (Math.abs(denom) < 1e-12) return 0;
    return clamp(0.5 * (y0 - y2) / denom, -0.5, 0.5);
  }

  function estimateBpmFromOnset(onsetInfo) {
    var onset = onsetInfo.onset;
    var hopSec = onsetInfo.hopSec;
    var n = onset.length;
    var minLag, maxLag, acf, bpm, score, bestBpm = 120, bestScore = -1;
    var coarse = [];
    var i, cand, fine, delta, y0, y1, y2, doubled, halved, sBest, sAlt, peaks, fitBest, fitAlt;

    if (n < 16 || hopSec <= 0) return 120;

    minLag = Math.max(2, Math.floor(60 / MAX_BPM / hopSec) - 2);
    maxLag = Math.min(n - 2, Math.ceil(60 / MIN_BPM / hopSec) + 4);
    if (maxLag <= minLag) return 120;
    acf = autocorrelate(onset, Math.min(n - 2, maxLag * 3 + 4));
    peaks = collectOnsetPeaks(onset, hopSec);

    for (bpm = MIN_BPM; bpm <= MAX_BPM; bpm += 0.5) {
      score = scoreTempo(onset, hopSec, acf, bpm, peaks);
      coarse.push({ bpm: bpm, score: score });
      if (score > bestScore) {
        bestScore = score;
        bestBpm = bpm;
      }
    }

    coarse.sort(function (a, b) {
      return b.score - a.score;
    });

    bestScore = -1;
    for (i = 0; i < Math.min(8, coarse.length); i++) {
      cand = coarse[i].bpm;
      for (fine = cand - 0.6; fine <= cand + 0.6; fine += 0.05) {
        if (fine < MIN_BPM || fine > MAX_BPM) continue;
        score = scoreTempo(onset, hopSec, acf, fine, peaks);
        if (score > bestScore) {
          bestScore = score;
          bestBpm = fine;
        }
      }
    }

    y1 = scoreTempo(onset, hopSec, acf, bestBpm, peaks);
    y0 = scoreTempo(onset, hopSec, acf, clamp(bestBpm - 0.05, MIN_BPM, MAX_BPM), peaks);
    y2 = scoreTempo(onset, hopSec, acf, clamp(bestBpm + 0.05, MIN_BPM, MAX_BPM), peaks);
    delta = parabolicPeak(y0, y1, y2) * 0.05;
    bestBpm = clamp(bestBpm + delta, MIN_BPM, MAX_BPM);

    sBest = scoreTempo(onset, hopSec, acf, bestBpm, peaks);
    doubled = bestBpm * 2;
    halved = bestBpm * 0.5;
    fitBest = gridFitScore(peaks, bestBpm, bestPhase(onset, hopSec, bestBpm).phase, onset.length * hopSec);
    if (bestBpm < 100 && doubled <= MAX_BPM) {
      sAlt = scoreTempo(onset, hopSec, acf, doubled, peaks);
      fitAlt = gridFitScore(peaks, doubled, bestPhase(onset, hopSec, doubled).phase, onset.length * hopSec);
      if (fitAlt >= fitBest + 0.08 || (sAlt >= sBest * 0.9 && fitAlt >= fitBest - 0.02)) {
        bestBpm = doubled;
        sBest = sAlt;
        fitBest = fitAlt;
      }
    }
    if (bestBpm > 155 && halved >= MIN_BPM) {
      sAlt = scoreTempo(onset, hopSec, acf, halved, peaks);
      fitAlt = gridFitScore(peaks, halved, bestPhase(onset, hopSec, halved).phase, onset.length * hopSec);
      if (fitAlt > fitBest + 0.12 && sAlt > sBest * 1.05) {
        bestBpm = halved;
      }
    }

    return Math.round(bestBpm * 100) / 100;
  }

  function firstTransientTime(mono, sampleRate) {
    var sr = sampleRate > 0 ? sampleRate : 44100;
    var n = mono.length;
    var i, a, peak = 0, thresh;
    if (!n) return 0;
    for (i = 0; i < n; i++) {
      a = mono[i] < 0 ? -mono[i] : mono[i];
      if (a > peak) peak = a;
    }
    if (peak < 1e-4) return 0;
    thresh = peak * 0.12;
    for (i = 0; i < n; i++) {
      a = mono[i] < 0 ? -mono[i] : mono[i];
      if (a >= thresh) return i / sr;
    }
    return 0;
  }

  function findAttackNear(mono, sampleRate, time, radiusSec) {
    var sr = sampleRate > 0 ? sampleRate : 44100;
    var start = Math.max(0, Math.floor((time - radiusSec) * sr));
    var end = Math.min(mono.length - 1, Math.ceil((time + radiusSec) * sr));
    var i, a, peak = 0, thresh;
    if (end <= start) return null;
    for (i = start; i <= end; i++) {
      a = mono[i] < 0 ? -mono[i] : mono[i];
      if (a > peak) peak = a;
    }
    if (peak < 0.04) return null;
    thresh = peak * 0.2;
    for (i = start; i <= end; i++) {
      a = mono[i] < 0 ? -mono[i] : mono[i];
      if (a >= thresh) return i / sr;
    }
    return null;
  }

  function median(values) {
    var arr = values.slice().sort(function (a, b) {
      return a - b;
    });
    var n = arr.length;
    if (!n) return 0;
    if (n % 2) return arr[(n - 1) >> 1];
    return 0.5 * (arr[n / 2 - 1] + arr[n / 2]);
  }

  function refinePhaseWithAttacks(mono, sampleRate, bpm, phase) {
    var period = 60 / bpm;
    var duration = mono.length / (sampleRate || 44100);
    var deltas = [];
    var t, attack, i;
    if (!(period > 0) || !mono.length) return phase;
    t = phase;
    while (t < 0) t += period;
    for (i = 0; i < 16 && t < duration; i++, t += period) {
      attack = findAttackNear(mono, sampleRate, t, Math.min(0.045, period * 0.18));
      if (attack != null) deltas.push(attack - t);
    }
    if (deltas.length < 2) return phase;
    return wrapPhase(phase + median(deltas), period);
  }

  function firstStrongOnset(onset, hopSec) {
    var n = onset.length;
    var i, peak = 0, thresh, t;
    for (i = 0; i < n; i++) {
      if (onset[i] > peak) peak = onset[i];
    }
    if (peak < 0.08) return 0;
    thresh = Math.max(0.18, peak * 0.42);
    if (onset[0] >= thresh) return 0;
    for (i = 1; i < n - 1; i++) {
      if (onset[i] >= thresh && onset[i] >= onset[i - 1] && onset[i] >= onset[i + 1]) {
        t = i * hopSec;
        return t;
      }
    }
    return 0;
  }

  function onsetEnergyNear(onset, hopSec, time, radiusSec) {
    var i, a, b, m = 0, idx;
    if (!onset.length || hopSec <= 0) return 0;
    a = Math.max(0, Math.floor((time - radiusSec) / hopSec));
    b = Math.min(onset.length - 1, Math.ceil((time + radiusSec) / hopSec));
    for (i = a; i <= b; i++) {
      if (onset[i] > m) m = onset[i];
    }
    idx = time / hopSec;
    m = Math.max(m, interpolate(onset, idx));
    return m;
  }

  function snapPhaseToOnset(onset, hopSec, bpm, phase) {
    var period = 60 / bpm;
    var duration = onset.length * hopSec;
    var t, idx, bestIdx, bestVal, localT, sum = 0, count = 0, snapped;
    if (period <= 0 || hopSec <= 0) return phase;
    t = phase;
    while (t < 0) t += period;
    for (; t < duration && count < 12; t += period) {
      idx = t / hopSec;
      bestIdx = idx;
      bestVal = -1;
      for (localT = -3; localT <= 3; localT++) {
        if (interpolate(onset, idx + localT) > bestVal) {
          bestVal = interpolate(onset, idx + localT);
          bestIdx = idx + localT;
        }
      }
      if (bestVal > 0.12) {
        sum += bestIdx * hopSec - t;
        count++;
      }
    }
    snapped = count ? phase + sum / count : phase;
    while (snapped < 0) snapped += period;
    while (snapped >= period) snapped -= period;
    return snapped;
  }

  function wrapPhase(phase, period) {
    if (!(period > 0)) return 0;
    while (phase < 0) phase += period;
    while (phase >= period) phase -= period;
    return phase;
  }

  function resolveGridOffset(onsetInfo, bpm, duration, firstTransient, mono, sampleRate) {
    var onset = onsetInfo.onset;
    var hopSec = onsetInfo.hopSec;
    var period = 60 / bpm;
    var phaseInfo, phase, first, alt, altScore, dist, prev, cand, onset0, onsetFirst;
    if (!(period > 0) || !onset.length) return 0;
    phaseInfo = bestPhase(onset, hopSec, bpm);
    phase = phaseInfo.phase;
    first = firstStrongOnset(onset, hopSec);
    if (isFiniteNumber(firstTransient) && firstTransient >= 0) {
      if (first <= 0.004 || firstTransient + 0.01 < first) first = firstTransient;
    }
    if (first <= 0.004 && phaseInfo.score < 0.04 && onsetEnergyNear(onset, hopSec, 0, 0.03) < 0.08) {
      return 0;
    }

    alt = wrapPhase(first, period);
    altScore = combPhaseScore(onset, hopSec, bpm, alt);
    dist = Math.abs(wrapPhase(first - phase, period));
    if (dist > period * 0.5) dist = period - dist;
    if (dist > period * 0.18 && altScore >= phaseInfo.score * 0.72) {
      phase = alt;
    }

    prev = phase - period;
    cand = prev < 0 ? 0 : prev;
    onset0 = onsetEnergyNear(onset, hopSec, cand, 0.035);
    onsetFirst = onsetEnergyNear(onset, hopSec, first, 0.035);
    if (phase > period * 0.55 && (first <= period * 0.22 || Math.abs(first - cand) < 0.04)) {
      if (onset0 >= 0.12 || onsetFirst >= 0.12 || first <= 0.012) {
        phase = first <= period * 0.22 ? first : cand;
      }
    }

    phase = snapPhaseToOnset(onset, hopSec, bpm, phase);
    phase = wrapPhase(phase, period);
    if (mono && mono.length) {
      phase = refinePhaseWithAttacks(mono, sampleRate, bpm, phase);
    }

    if (phase > period - 0.012) {
      onset0 = onsetEnergyNear(onset, hopSec, 0, 0.02);
      if ((onset0 >= 0.1 || first <= 0.012) && Math.abs(first) <= 0.012) phase = 0;
      else phase = wrapPhase(phase, period);
    }
    if (phase < 0.004 && first <= 0.012) phase = 0;
    if (duration > 0 && phase > duration) phase = 0;
    return Math.round(phase * 10000) / 10000;
  }

  function buildBeats(bpm, gridOffset, duration) {
    var beats = [];
    var period = 60 / bpm;
    var t, guard = 0;
    if (!(period > 0) || !(duration > 0)) return beats;
    t = gridOffset;
    while (t - period >= -0.02 && guard < 10000) {
      t -= period;
      guard++;
    }
    if (t < 0) t = t > -0.02 ? 0 : t + period;
    guard = 0;
    for (; t <= duration + 1e-6 && guard < 200000; t += period) {
      beats.push(Math.round(t * 10000) / 10000);
      guard++;
    }
    return beats;
  }

  function emptyAnalysis() {
    var peaks = new Float32Array(MIN_PEAK_BINS);
    return {
      peaks: peaks,
      low: new Float32Array(MIN_PEAK_BINS),
      mid: new Float32Array(MIN_PEAK_BINS),
      high: new Float32Array(MIN_PEAK_BINS),
      bpm: 120,
      gridOffset: 0,
      beats: []
    };
  }

  function estimateBpm(audioBuffer) {
    if (!audioBuffer || !audioBuffer.length) return 120;
    var mono = mixToMono(audioBuffer);
    var onsetInfo = buildOnsetEnvelope(mono, audioBuffer.sampleRate || 44100);
    return estimateBpmFromOnset(onsetInfo);
  }

  function analyzeBuffer(audioBuffer, knownBpmOrNull) {
    var result, mono, duration, bands, onsetInfo, bpm, known, gridOffset;
    if (!audioBuffer || !audioBuffer.length) return emptyAnalysis();

    duration = safeDuration(audioBuffer);
    mono = mixToMono(audioBuffer);
    bands = extractPeaksAndBands(mono, audioBuffer.sampleRate || 44100, duration);
    onsetInfo = buildOnsetEnvelope(mono, audioBuffer.sampleRate || 44100);

    known = knownBpmOrNull;
    if (known != null && isFiniteNumber(Number(known)) && Number(known) > 0) {
      bpm = Number(known);
    } else {
      bpm = estimateBpmFromOnset(onsetInfo);
    }
    if (!(bpm > 0)) bpm = 120;

    gridOffset = resolveGridOffset(
      onsetInfo,
      bpm,
      duration,
      firstTransientTime(mono, audioBuffer.sampleRate || 44100),
      mono,
      audioBuffer.sampleRate || 44100
    );
    result = {
      peaks: bands.peaks,
      low: bands.low,
      mid: bands.mid,
      high: bands.high,
      bpm: bpm,
      gridOffset: gridOffset,
      beats: buildBeats(bpm, gridOffset, duration)
    };
    return result;
  }

  function cueTime(cue) {
    if (cue == null) return NaN;
    if (typeof cue === 'number') return cue;
    if (isFiniteNumber(cue.time)) return cue.time;
    if (isFiniteNumber(cue.t)) return cue.t;
    if (isFiniteNumber(cue.sec)) return cue.sec;
    if (isFiniteNumber(cue.position)) return cue.position;
    if (isFiniteNumber(cue.at)) return cue.at;
    return NaN;
  }

  function cueColor(cue, fallback) {
    if (cue && typeof cue === 'object') {
      if (typeof cue.color === 'string' && cue.color) return cue.color;
      if (typeof cue.colour === 'string' && cue.colour) return cue.colour;
    }
    return fallback;
  }

  function cueLabel(cue, index) {
    if (cue && typeof cue === 'object') {
      if (cue.label != null) return String(cue.label);
      if (cue.name != null) return String(cue.name);
      if (cue.index != null) return String(cue.index);
    }
    return String(index + 1);
  }

  function normalizeCues(cues) {
    var out = [];
    var i, t;
    if (!cues || !cues.length) return out;
    for (i = 0; i < cues.length; i++) {
      t = cueTime(cues[i]);
      if (isFiniteNumber(t)) {
        out.push({
          time: t,
          color: cueColor(cues[i], null),
          label: cueLabel(cues[i], i)
        });
      }
    }
    return out;
  }

  function normalizeLoop(loopRange) {
    var a, b, tmp;
    if (!loopRange) return null;
    if (Object.prototype.toString.call(loopRange) === '[object Array]') {
      a = Number(loopRange[0]);
      b = Number(loopRange[1]);
    } else {
      a = Number(
        loopRange.start != null
          ? loopRange.start
          : loopRange.startSec != null
            ? loopRange.startSec
            : loopRange.in != null
              ? loopRange.in
              : loopRange[0]
      );
      b = Number(
        loopRange.end != null
          ? loopRange.end
          : loopRange.endSec != null
            ? loopRange.endSec
            : loopRange.out != null
              ? loopRange.out
              : loopRange[1]
      );
    }
    if (!isFiniteNumber(a) || !isFiniteNumber(b)) return null;
    if (b < a) {
      tmp = a;
      a = b;
      b = tmp;
    }
    if (b - a < 1e-4) return null;
    return { start: a, end: b };
  }

  function analysisDuration(analysis, duration) {
    if (isFiniteNumber(duration) && duration > 0) return duration;
    if (analysis && analysis.beats && analysis.beats.length) {
      return analysis.beats[analysis.beats.length - 1] + (analysis.bpm > 0 ? 60 / analysis.bpm : 0.5);
    }
    return 1;
  }

  function sampleBand(arr, duration, t) {
    var n, x;
    if (!arr || !arr.length || !(duration > 0)) return 0;
    n = arr.length;
    x = (t / duration) * (n - 1);
    if (x < 0 || x > n - 1) return 0;
    return interpolate(arr, x);
  }

  function bandColor(low, mid, high) {
    var l = clamp(low, 0, 1);
    var m = clamp(mid, 0, 1);
    var h = clamp(high, 0, 1);
    var sum = l + m + h;
    var amberMix, mr, mg, mb, r, g, b, lift;
    if (sum < 1e-5) {
      return 'rgba(70, 86, 102, 0.55)';
    }
    amberMix = clamp(m * 0.55 + l * 0.15, 0, 1);
    mr = COL_MID[0] * (1 - amberMix) + COL_MID_AMBER[0] * amberMix;
    mg = COL_MID[1] * (1 - amberMix) + COL_MID_AMBER[1] * amberMix;
    mb = COL_MID[2] * (1 - amberMix) + COL_MID_AMBER[2] * amberMix;
    r = (COL_LOW[0] * l + mr * m + COL_HIGH[0] * h) / sum;
    g = (COL_LOW[1] * l + mg * m + COL_HIGH[1] * h) / sum;
    b = (COL_LOW[2] * l + mb * m + COL_HIGH[2] * h) / sum;
    lift = 0.55 + 0.45 * clamp(Math.max(l, m, h), 0, 1);
    r = clamp(Math.round(r * lift + 18), 0, 255);
    g = clamp(Math.round(g * lift + 18), 0, 255);
    b = clamp(Math.round(b * lift + 18), 0, 255);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function prepareCanvas(canvas) {
    var ctx, dpr, cssW, cssH;
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    ctx = canvas.getContext('2d');
    if (!ctx) return null;
    cssW = canvas.clientWidth || canvas.width || 0;
    cssH = canvas.clientHeight || canvas.height || 0;
    dpr = 1;
    if (typeof root.devicePixelRatio === 'number' && root.devicePixelRatio > 0) {
      dpr = Math.min(2.5, root.devicePixelRatio);
    }
    if (cssW > 0 && cssH > 0) {
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.max(1, Math.round(cssW * dpr));
        canvas.height = Math.max(1, Math.round(cssH * dpr));
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { ctx: ctx, width: cssW, height: cssH };
    }
    cssW = canvas.width || 1;
    cssH = canvas.height || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return { ctx: ctx, width: cssW, height: cssH };
  }

  function drawBeatGrid(ctx, beats, timeToX, height, y0) {
    var i, x, isBar;
    if (!beats || !beats.length) return;
    ctx.save();
    ctx.lineWidth = 1;
    for (i = 0; i < beats.length; i++) {
      x = timeToX(beats[i]);
      isBar = i % 4 === 0;
      ctx.strokeStyle = isBar ? COL_BAR : COL_GRID;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, y0);
      ctx.lineTo(x + 0.5, y0 + height);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLoopRegion(ctx, loop, timeToX, width, height) {
    var x0, x1, left, right;
    if (!loop) return;
    x0 = timeToX(loop.start);
    x1 = timeToX(loop.end);
    left = Math.min(x0, x1);
    right = Math.max(x0, x1);
    if (right < 0 || left > width) return;
    ctx.save();
    ctx.fillStyle = 'rgba(64, 196, 255, 0.16)';
    ctx.fillRect(left, 0, Math.max(1, right - left), height);
    ctx.strokeStyle = 'rgba(90, 220, 255, 0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left + 0.5, 0);
    ctx.lineTo(left + 0.5, height);
    ctx.moveTo(right + 0.5, 0);
    ctx.lineTo(right + 0.5, height);
    ctx.stroke();
    ctx.restore();
  }

  function drawCueFlags(ctx, cues, timeToX, width, accent) {
    var i, cue, x, color;
    for (i = 0; i < cues.length; i++) {
      cue = cues[i];
      x = timeToX(cue.time);
      if (x < -12 || x > width + 12) continue;
      color = cue.color || accent || '#ff4fd8';
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, 18);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, 1);
      ctx.lineTo(x + 11, 6);
      ctx.lineTo(x, 11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#081018';
      ctx.font = '9px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(cue.label, x + 2, 9);
      ctx.restore();
    }
  }

  function drawColoredWave(ctx, analysis, duration, timeAtX, width, height, mirror) {
    var x, t, peak, low, mid, high, amp, midY, y0, y1, color;
    midY = height * 0.5;
    for (x = 0; x < width; x++) {
      t = timeAtX(x);
      if (t < 0 || t > duration) continue;
      peak = sampleBand(analysis.peaks, duration, t);
      low = sampleBand(analysis.low, duration, t);
      mid = sampleBand(analysis.mid, duration, t);
      high = sampleBand(analysis.high, duration, t);
      amp = Math.max(peak, low * 0.92, mid * 0.8, high * 0.7);
      if (amp <= 0.004) continue;
      color = bandColor(low, mid, high);
      ctx.fillStyle = color;
      if (mirror) {
        y0 = midY - amp * (midY - 2);
        y1 = midY + amp * (midY - 2);
        ctx.fillRect(x, y0, 1, Math.max(1, y1 - y0));
      } else {
        y1 = height - 1;
        y0 = y1 - amp * (height - 3);
        ctx.fillRect(x, y0, 1, Math.max(1, y1 - y0));
      }
    }
  }

  function drawScrollWave(canvas, analysis, playheadSec, duration, cues, loopRange, colorAccent) {
    var prep = prepareCanvas(canvas);
    var ctx, width, height, dur, playhead, windowSec, t0, accent, cueList, loop;
    if (!prep) return;
    ctx = prep.ctx;
    width = prep.width;
    height = prep.height;
    analysis = analysis || emptyAnalysis();
    dur = analysisDuration(analysis, duration);
    playhead = isFiniteNumber(playheadSec) ? playheadSec : 0;
    windowSec = clamp(dur * 0.28, 4, 10);
    if (windowSec > dur && dur > 0) windowSec = Math.max(dur, 4);
    t0 = playhead - windowSec * 0.5;
    accent = typeof colorAccent === 'string' && colorAccent ? colorAccent : COL_PLAYHEAD;
    cueList = normalizeCues(cues);
    loop = normalizeLoop(loopRange);

    ctx.save();
    ctx.fillStyle = COL_BG;
    ctx.fillRect(0, 0, width, height);

    function timeToX(t) {
      return ((t - t0) / windowSec) * width;
    }
    function timeAtX(x) {
      return t0 + (x / Math.max(1, width)) * windowSec;
    }

    drawLoopRegion(ctx, loop, timeToX, width, height);
    drawBeatGrid(ctx, analysis.beats, timeToX, height, 0);
    drawColoredWave(ctx, analysis, dur, timeAtX, width, height, true);
    drawCueFlags(ctx, cueList, timeToX, width, accent);

    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(width * 0.5 + 0.5, 0);
    ctx.lineTo(width * 0.5 + 0.5, height);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(width * 0.5 - 5, 0);
    ctx.lineTo(width * 0.5 + 5, 0);
    ctx.lineTo(width * 0.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawOverview(canvas, analysis, playheadSec, duration, cues, loopRange) {
    var prep = prepareCanvas(canvas);
    var ctx, width, height, dur, playhead, cueList, loop, x;
    if (!prep) return;
    ctx = prep.ctx;
    width = prep.width;
    height = prep.height;
    analysis = analysis || emptyAnalysis();
    dur = analysisDuration(analysis, duration);
    playhead = isFiniteNumber(playheadSec) ? playheadSec : 0;
    cueList = normalizeCues(cues);
    loop = normalizeLoop(loopRange);

    ctx.save();
    ctx.fillStyle = COL_BG;
    ctx.fillRect(0, 0, width, height);

    function timeToX(t) {
      return (t / Math.max(dur, 1e-6)) * width;
    }
    function timeAtX(px) {
      return (px / Math.max(1, width)) * dur;
    }

    drawLoopRegion(ctx, loop, timeToX, width, height);
    drawColoredWave(ctx, analysis, dur, timeAtX, width, height, false);
    drawBeatGrid(ctx, analysis.beats, timeToX, height, 0);
    drawCueFlags(ctx, cueList, timeToX, width, '#ff4fd8');

    x = timeToX(clamp(playhead, 0, dur));
    ctx.strokeStyle = COL_PLAYHEAD;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
    ctx.stroke();
    ctx.fillStyle = COL_PLAYHEAD;
    ctx.fillRect(x - 1, 0, 3, height);
    ctx.restore();
  }

  var api = {
    analyzeBuffer: analyzeBuffer,
    estimateBpm: estimateBpm,
    drawScrollWave: drawScrollWave,
    drawOverview: drawOverview
  };

  root.DeckPulseAnalysis = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
