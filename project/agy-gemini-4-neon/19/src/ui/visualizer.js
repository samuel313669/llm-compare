(function (TR808) {
  'use strict';

  var THEMES = {
    amber: {
      bg: '#0B0804',
      grid: 'rgba(255, 176, 0, 0.11)',
      bar: 'rgba(255, 160, 0, 0.34)',
      barBright: 'rgba(255, 198, 64, 0.88)',
      trace: '#FFCA4B',
      glow: 'rgba(255, 170, 0, 0.85)',
      text: 'rgba(255, 204, 96, 0.90)',
      dimText: 'rgba(255, 176, 0, 0.55)',
      ambientGlow: 'rgba(255, 176, 0, 0.055)',
      axisTick: 'rgba(255, 186, 48, 0.24)',
      badgeBg: 'rgba(255, 176, 0, 0.14)',
      badgeBorder: 'rgba(255, 190, 56, 0.42)'
    },
    green: {
      bg: '#050C07',
      grid: 'rgba(51, 255, 136, 0.11)',
      bar: 'rgba(42, 232, 120, 0.32)',
      barBright: 'rgba(92, 255, 160, 0.88)',
      trace: '#57FF9F',
      glow: 'rgba(51, 255, 136, 0.85)',
      text: 'rgba(116, 255, 176, 0.92)',
      dimText: 'rgba(51, 255, 136, 0.55)',
      ambientGlow: 'rgba(51, 255, 136, 0.055)',
      axisTick: 'rgba(82, 255, 158, 0.24)',
      badgeBg: 'rgba(51, 255, 136, 0.13)',
      badgeBorder: 'rgba(87, 255, 159, 0.40)'
    }
  };

  var VALID_MODES = {
    dual: true,
    scope: true,
    spectrum: true
  };

  var MODE_BADGES = {
    dual: 'DUAL',
    scope: 'SCOPE',
    spectrum: 'SPEC'
  };

  var WAVEFORM_LABELS = {
    sawtooth: 'SAW',
    saw: 'SAW',
    square: 'SQR',
    sqr: 'SQR',
    triangle: 'TRI',
    tri: 'TRI',
    sine: 'SIN',
    sin: 'SIN'
  };

  var DEFAULT_TELEMETRY = {
    presetName: 'Classic Hip-Hop',
    bpm: 92,
    swing: 18,
    waveform: 'SAW',
    cutoff: 1400,
    resonance: 5.5,
    activeNote: '---',
    isPlaying: false,
    audioReady: false
  };

  var FONT_STACK = "'JetBrains Mono', 'SFMono-Regular', 'Consolas', 'Menlo', 'Courier New', monospace";

  function clamp(val, min, max) {
    return val < min ? min : (val > max ? max : val);
  }

  function nowTimestamp() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function formatWaveform(raw) {
    if (!raw && raw !== 0) return 'SAW';
    var key = String(raw).trim().toLowerCase();
    return WAVEFORM_LABELS[key] || String(raw).trim().toUpperCase().slice(0, 4);
  }

  function formatCutoff(hz) {
    var num = Number(hz);
    if (!isFinite(num) || num <= 0) return '0Hz';
    if (num >= 1000) {
      var khz = num / 1000;
      return (khz >= 10 ? khz.toFixed(0) : khz.toFixed(1)) + 'kHz';
    }
    return Math.round(num) + 'Hz';
  }

  function formatResonance(q) {
    var num = Number(q);
    if (!isFinite(num)) return '0.0';
    return num.toFixed(1);
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function truncateText(ctx, text, maxWidth) {
    if (!text || maxWidth <= 0) return '';
    if (ctx.measureText(text).width <= maxWidth) return text;
    var ellipsis = '...';
    var ellW = ctx.measureText(ellipsis).width;
    if (maxWidth <= ellW) return '';
    var trimmed = text;
    while (trimmed.length > 1 && ctx.measureText(trimmed).width + ellW > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    return trimmed + ellipsis;
  }

  /**
   * Build 32 logarithmically spaced frequency bands across the FFT spectrum
   * so sub-bass (808 kick), midrange (acid synth / snare body), and crisp
   * high-frequency harmonics (metallic hi-hats / clap) appear evenly balanced.
   */
  function buildLogBands(barCount, binCount, sampleRate) {
    var sr = sampleRate && sampleRate > 0 ? sampleRate : 44100;
    var nyquist = sr * 0.5;
    var minFreq = 32;
    var maxFreq = Math.min(18000, nyquist * 0.92);
    var binHz = nyquist / Math.max(1, binCount);
    var ratio = maxFreq / minFreq;
    var bands = new Array(barCount);

    for (var i = 0; i < barCount; i++) {
      var f0 = minFreq * Math.pow(ratio, i / barCount);
      var f1 = minFreq * Math.pow(ratio, (i + 1) / barCount);
      var exactStart = clamp(f0 / binHz, 1, binCount - 1);
      var exactEnd = clamp(f1 / binHz, exactStart, binCount - 1);
      // Slight high-end perceptual tilt so crisp hats balance deep 808 bass
      var tilt = 1.0 + 0.24 * (i / Math.max(1, barCount - 1));
      bands[i] = {
        start: exactStart,
        end: exactEnd,
        tilt: tilt
      };
    }
    return bands;
  }

  /**
   * Retro Hardware OLED Oscilloscope & Spectrum Visualizer.
   * Renders a deep amber or phosphor-green recessed glass display with
   * calibration graticule, 32-band logarithmic segmented spectrum bars with
   * falling peak-hold caps, zero-crossing stabilized oscilloscope trace,
   * scanline texture, and live corner HUD telemetry.
   */
  class OledVisualizer {
    constructor(canvasElement, options) {
      if (!canvasElement || typeof canvasElement.getContext !== 'function') {
        throw new Error('TR808.OledVisualizer requires a valid HTMLCanvasElement.');
      }

      var opts = options && typeof options === 'object' ? options : {};

      this.canvas = canvasElement;
      this.ctx = canvasElement.getContext('2d');
      if (!this.ctx) {
        throw new Error('TR808.OledVisualizer failed to obtain a 2D rendering context.');
      }

      // Capture initial intrinsic fallback dimensions before DPR scaling
      var attrW = typeof canvasElement.getAttribute === 'function'
        ? parseInt(canvasElement.getAttribute('width'), 10)
        : 0;
      var attrH = typeof canvasElement.getAttribute === 'function'
        ? parseInt(canvasElement.getAttribute('height'), 10)
        : 0;
      this._fallbackWidth = attrW > 0 ? attrW : (canvasElement.width > 0 ? canvasElement.width : 460);
      this._fallbackHeight = attrH > 0 ? attrH : (canvasElement.height > 0 ? canvasElement.height : 120);

      this.width = this._fallbackWidth;
      this.height = this._fallbackHeight;
      this.dpr = 1;

      this.theme = 'amber';
      this.palette = THEMES.amber;
      this.mode = 'dual';

      this.barCount = 32;
      this.barLevels = new Float32Array(this.barCount);
      this.peakHold = new Float32Array(this.barCount);
      this.peakHoldTimers = new Float32Array(this.barCount);

      this.analyser = null;
      this.timeData = null;
      this.freqData = null;
      this._logBands = null;
      this._analyserFftSize = 0;
      this._analyserBinCount = 0;

      this.telemetry = Object.assign({}, DEFAULT_TELEMETRY);

      this._running = false;
      this._rafId = null;
      this._useTimeoutRaf = false;
      this._lastFrameTime = 0;
      this._scanlinePattern = null;
      this._boundLoop = this._loop.bind(this);

      if (opts.theme) {
        this.setTheme(opts.theme);
      }
      if (opts.mode) {
        this.setMode(opts.mode);
      }
      if (opts.telemetry && typeof opts.telemetry === 'object') {
        this.setTelemetry(opts.telemetry);
      }
      if (opts.analyser) {
        this.attachAnalyser(opts.analyser);
      }

      this._initScanlinePattern();
      this.resize();
    }

    _initScanlinePattern() {
      try {
        if (typeof document === 'undefined' || !document.createElement) return;
        var patCanvas = document.createElement('canvas');
        patCanvas.width = 2;
        patCanvas.height = 3;
        var pctx = patCanvas.getContext('2d');
        if (!pctx) return;
        pctx.clearRect(0, 0, 2, 3);
        pctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
        pctx.fillRect(0, 0, 2, 1);
        this._scanlinePattern = this.ctx.createPattern(patCanvas, 'repeat');
      } catch (e) {
        this._scanlinePattern = null;
      }
    }

    attachAnalyser(analyserNode) {
      if (!analyserNode) {
        this.analyser = null;
        this.timeData = null;
        this.freqData = null;
        this._logBands = null;
        this._analyserFftSize = 0;
        this._analyserBinCount = 0;
        return;
      }

      this.analyser = analyserNode;
      this._syncAnalyserBuffers();
    }

    _syncAnalyserBuffers() {
      if (!this.analyser) return;

      var fftSize = this.analyser.fftSize || 2048;
      var binCount = this.analyser.frequencyBinCount || (fftSize >> 1);

      if (
        !this.timeData ||
        !this.freqData ||
        this._analyserFftSize !== fftSize ||
        this._analyserBinCount !== binCount
      ) {
        this.timeData = new Uint8Array(fftSize);
        this.freqData = new Uint8Array(binCount);
        this._analyserFftSize = fftSize;
        this._analyserBinCount = binCount;

        var sampleRate =
          this.analyser.context && this.analyser.context.sampleRate
            ? this.analyser.context.sampleRate
            : 44100;
        this._logBands = buildLogBands(this.barCount, binCount, sampleRate);
      }
    }

    setTheme(theme) {
      if (typeof theme !== 'string') return;
      var key = theme.toLowerCase();
      if (!THEMES[key]) return;
      this.theme = key;
      this.palette = THEMES[key];
    }

    setMode(mode) {
      if (typeof mode !== 'string') return;
      var key = mode.toLowerCase();
      if (!VALID_MODES[key]) return;
      this.mode = key;
    }

    setTelemetry(partial) {
      if (!partial || typeof partial !== 'object') return;
      var keys = Object.keys(partial);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (partial[k] !== undefined) {
          this.telemetry[k] = partial[k];
        }
      }
    }

    resize() {
      var rect =
        typeof this.canvas.getBoundingClientRect === 'function'
          ? this.canvas.getBoundingClientRect()
          : null;

      var cssW = 0;
      var cssH = 0;

      if (rect && rect.width > 0 && rect.height > 0) {
        cssW = Math.round(rect.width);
        cssH = Math.round(rect.height);
      } else {
        cssW = this.canvas.clientWidth > 0 ? this.canvas.clientWidth : this._fallbackWidth;
        cssH = this.canvas.clientHeight > 0 ? this.canvas.clientHeight : this._fallbackHeight;
      }

      cssW = Math.max(1, cssW || 460);
      cssH = Math.max(1, cssH || 120);

      var rawDpr = typeof window !== 'undefined' && window.devicePixelRatio ? window.devicePixelRatio : 1;
      var dpr = Math.min(Math.max(rawDpr, 1), 2);

      var targetW = Math.max(1, Math.round(cssW * dpr));
      var targetH = Math.max(1, Math.round(cssH * dpr));

      var changed = false;
      if (this.canvas.width !== targetW) {
        this.canvas.width = targetW;
        changed = true;
      }
      if (this.canvas.height !== targetH) {
        this.canvas.height = targetH;
        changed = true;
      }

      this.width = cssW;
      this.height = cssH;
      this.dpr = dpr;

      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return changed;
    }

    start() {
      if (this._running) return;
      this._running = true;
      this._lastFrameTime = 0;
      this._scheduleNextFrame();
    }

    stop() {
      this._running = false;
      if (this._rafId !== null) {
        if (this._useTimeoutRaf) {
          clearTimeout(this._rafId);
        } else if (typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(this._rafId);
        }
        this._rafId = null;
      }
    }

    _scheduleNextFrame() {
      if (!this._running) return;
      if (typeof requestAnimationFrame === 'function') {
        this._useTimeoutRaf = false;
        this._rafId = requestAnimationFrame(this._boundLoop);
      } else {
        this._useTimeoutRaf = true;
        var self = this;
        this._rafId = setTimeout(function () {
          self._loop(nowTimestamp());
        }, 16);
      }
    }

    _loop(nowMs) {
      if (!this._running) return;
      this._rafId = null;
      this.drawFrame(nowMs);
      this._scheduleNextFrame();
    }

    drawFrame(nowMs) {
      var now = typeof nowMs === 'number' && isFinite(nowMs) ? nowMs : nowTimestamp();
      var dt = this._lastFrameTime > 0 ? clamp((now - this._lastFrameTime) * 0.001, 0.001, 0.1) : 1 / 60;
      this._lastFrameTime = now;

      // Ensure backing buffer stays sharp whenever CSS layout changes
      this.resize();

      var ctx = this.ctx;
      var w = this.width;
      var h = this.height;
      var pal = this.palette;

      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Compute clean layout bounds for HUD and main OLED plot area
      var padX = clamp(Math.round(w * 0.022), 7, 14);
      var hudTopH = clamp(Math.round(h * 0.17), 15, 22);
      var hudBottomH = clamp(Math.round(h * 0.16), 14, 20);
      var plotX = padX;
      var plotY = hudTopH;
      var plotW = Math.max(20, w - padX * 2);
      var plotH = Math.max(20, h - hudTopH - hudBottomH);

      // 1. Dark recessed OLED glass background + subtle radial vignette
      this._drawBackground(ctx, w, h, pal);

      // 2. Oscilloscope calibration graticule (8 horiz × 4 vert divisions + center ticks)
      this._drawGraticule(ctx, plotX, plotY, plotW, plotH, pal);

      // Keep analyser buffers synchronized if fftSize changed externally
      if (this.analyser) {
        this._syncAnalyserBuffers();
      }

      // 3. Spectrum analyzer (32 log-spaced segmented OLED bars + peak-hold caps)
      if (this.mode === 'dual' || this.mode === 'spectrum') {
        this._updateSpectrumData(dt);
        this._drawSpectrum(ctx, plotX, plotY, plotW, plotH, pal, this.mode === 'dual');
      } else {
        // Gently decay stored spectrum peak holds while hidden
        this._decaySpectrumIdle(dt);
      }

      // 4. Oscilloscope waveform trace (rising-edge zero-crossing stabilized)
      if (this.mode === 'dual' || this.mode === 'scope') {
        this._drawOscilloscope(ctx, plotX, plotY, plotW, plotH, pal, now);
      }

      // 5. Subtle retro OLED scanline texture
      this._drawScanlines(ctx, w, h);

      // 6. Clean corner HUD telemetry
      this._drawHud(ctx, w, h, padX, hudTopH, hudBottomH, pal, now);

      ctx.restore();
    }

    _drawBackground(ctx, w, h, pal) {
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);

      var cx = w * 0.5;
      var cy = h * 0.5;
      var outerR = Math.max(w, h) * 0.68;
      var grad = ctx.createRadialGradient(cx, cy, outerR * 0.08, cx, cy, outerR);
      grad.addColorStop(0, pal.ambientGlow);
      grad.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.52)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle recessed inner glass edge
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
    }

    _drawGraticule(ctx, x, y, w, h, pal) {
      var cols = 8;
      var rows = 4;
      var midX = x + w * 0.5;
      var midY = y + h * 0.5;

      ctx.save();
      ctx.lineWidth = 1;
      ctx.strokeStyle = pal.grid;

      // Vertical division lines (8 horizontal divisions)
      ctx.beginPath();
      for (var c = 0; c <= cols; c++) {
        var gx = Math.floor(x + (w * c) / cols) + 0.5;
        ctx.moveTo(gx, y);
        ctx.lineTo(gx, y + h);
      }
      // Horizontal division lines (4 vertical divisions)
      for (var r = 0; r <= rows; r++) {
        var gy = Math.floor(y + (h * r) / rows) + 0.5;
        ctx.moveTo(x, gy);
        ctx.lineTo(x + w, gy);
      }
      ctx.stroke();

      // Subtle calibration center-axis ticks (5 subdivisions per division)
      ctx.strokeStyle = pal.axisTick;
      ctx.beginPath();

      var subX = cols * 5;
      var hTickHalf = clamp(Math.round(h * 0.025), 2, 3);
      var cySnap = Math.floor(midY) + 0.5;
      for (var tx = 1; tx < subX; tx++) {
        if (tx % 5 === 0) continue;
        var px = Math.floor(x + (w * tx) / subX) + 0.5;
        ctx.moveTo(px, cySnap - hTickHalf);
        ctx.lineTo(px, cySnap + hTickHalf);
      }

      var subY = rows * 5;
      var vTickHalf = clamp(Math.round(w * 0.006), 2, 3);
      var cxSnap = Math.floor(midX) + 0.5;
      for (var ty = 1; ty < subY; ty++) {
        if (ty % 5 === 0) continue;
        var py = Math.floor(y + (h * ty) / subY) + 0.5;
        ctx.moveTo(cxSnap - vTickHalf, py);
        ctx.lineTo(cxSnap + vTickHalf, py);
      }
      ctx.stroke();

      ctx.restore();
    }

    _decaySpectrumIdle(dt) {
      var decayFactor = Math.exp(-dt * 10);
      var peakFall = dt * 0.65;
      for (var i = 0; i < this.barCount; i++) {
        this.barLevels[i] *= decayFactor;
        if (this.barLevels[i] < 0.002) this.barLevels[i] = 0;
        this.peakHoldTimers[i] = Math.max(0, this.peakHoldTimers[i] - dt);
        if (this.peakHoldTimers[i] <= 0) {
          this.peakHold[i] = Math.max(0, this.peakHold[i] - peakFall);
        }
      }
    }

    _updateSpectrumData(dt) {
      if (!this.analyser || !this.freqData || !this._logBands) {
        this._decaySpectrumIdle(dt);
        return;
      }

      this.analyser.getByteFrequencyData(this.freqData);

      var freqData = this.freqData;
      var binCount = freqData.length;
      var bands = this._logBands;
      var releaseFactor = Math.exp(-dt * 12);
      var peakFallRate = dt * 0.62;

      for (var i = 0; i < this.barCount; i++) {
        var band = bands[i];
        var raw = 0;

        if (band.end - band.start < 1.0) {
          // Fractional linear interpolation for dense sub-bass log bands
          var idx0 = Math.floor(band.start);
          var idx1 = Math.min(binCount - 1, idx0 + 1);
          var frac = band.start - idx0;
          raw = freqData[idx0] * (1 - frac) + freqData[idx1] * frac;
        } else {
          var s = Math.floor(band.start);
          var e = Math.min(binCount - 1, Math.ceil(band.end));
          var sum = 0;
          var peak = 0;
          var count = 0;
          for (var b = s; b <= e; b++) {
            var v = freqData[b];
            sum += v;
            if (v > peak) peak = v;
            count++;
          }
          var avg = count > 0 ? sum / count : 0;
          // Blend peak and average so narrow synth resonances and hats stay lively
          raw = peak * 0.65 + avg * 0.35;
        }

        // Normalize and apply subtle perceptual tilt + gentle visual curve
        var norm = clamp((raw / 255) * band.tilt, 0, 1);
        norm = Math.pow(norm, 0.92);

        // Fast attack on transients, smooth hardware-style release
        var prev = this.barLevels[i];
        var smoothed = norm >= prev ? prev + (norm - prev) * 0.78 : Math.max(norm, prev * releaseFactor);
        if (smoothed < 0.003) smoothed = 0;
        this.barLevels[i] = smoothed;

        // Falling peak-hold cap with brief vintage dwell
        if (smoothed >= this.peakHold[i]) {
          this.peakHold[i] = smoothed;
          this.peakHoldTimers[i] = 0.16;
        } else {
          if (this.peakHoldTimers[i] > 0) {
            this.peakHoldTimers[i] -= dt;
          } else {
            this.peakHold[i] = Math.max(smoothed, this.peakHold[i] - peakFallRate);
          }
        }
      }
    }

    _drawSpectrum(ctx, x, y, w, h, pal, isDual) {
      var barCount = this.barCount;
      var gapX = w >= 360 ? 2.5 : 1.5;
      var barW = (w - gapX * (barCount - 1)) / barCount;
      if (barW < 1) {
        gapX = 1;
        barW = Math.max(1, (w - gapX * (barCount - 1)) / barCount);
      }

      var segH = h >= 85 ? 2.5 : 2;
      var segGap = 1.5;
      var segStep = segH + segGap;
      var maxSegs = Math.max(6, Math.floor((h - 2) / segStep));
      var baseBottom = y + h - 1;

      ctx.save();

      // Subtle baseline anchors beneath every bar
      ctx.fillStyle = pal.grid;
      for (var k = 0; k < barCount; k++) {
        var bx0 = x + k * (barW + gapX);
        ctx.fillRect(bx0, baseBottom - 1, barW, 1);
      }

      // Segmented OLED bars
      for (var i = 0; i < barCount; i++) {
        var level = this.barLevels[i];
        var peak = this.peakHold[i];
        var bx = x + i * (barW + gapX);
        var litSegs = Math.round(level * maxSegs);

        if (litSegs > 0) {
          for (var s = 0; s < litSegs; s++) {
            var segY = baseBottom - (s + 1) * segStep + segGap;
            if (segY < y) break;

            var heightRatio = (s + 1) / maxSegs;
            if (isDual) {
              // Keep bars subtly translucent behind the scope waveform trace
              if (heightRatio > 0.78) {
                ctx.globalAlpha = 0.58;
                ctx.fillStyle = pal.barBright;
              } else {
                ctx.globalAlpha = 0.9;
                ctx.fillStyle = pal.bar;
              }
            } else {
              // Dedicated spectrum mode: richer illuminated OLED segments
              if (heightRatio > 0.74) {
                ctx.globalAlpha = 0.96;
                ctx.fillStyle = pal.barBright;
              } else if (heightRatio > 0.42) {
                ctx.globalAlpha = 0.72;
                ctx.fillStyle = pal.barBright;
              } else {
                ctx.globalAlpha = 1.0;
                ctx.fillStyle = pal.bar;
              }
            }
            ctx.fillRect(bx, segY, barW, segH);
          }
        }

        // Glowing falling peak-hold cap
        if (peak > 0.018) {
          var peakSeg = clamp(Math.round(peak * maxSegs) - 1, 0, maxSegs - 1);
          var capY = Math.max(y, baseBottom - (peakSeg + 1) * segStep + segGap);
          ctx.globalAlpha = isDual ? 0.68 : 0.95;
          ctx.fillStyle = pal.barBright;
          ctx.shadowColor = pal.glow;
          ctx.shadowBlur = isDual ? 3 : 6;
          ctx.fillRect(bx, capY, barW, Math.max(1.8, segH * 0.85));
          ctx.shadowBlur = 0;
        }
      }

      ctx.restore();
    }

    _findRisingZeroCrossing(data, maxDev) {
      var len = data.length;
      var halfLen = Math.floor(len * 0.5);
      if (halfLen < 4) return { index: 0, frac: 0 };

      // Hysteresis prevents false triggers on tiny noise fluctuations near zero
      var hyster = clamp(Math.floor(maxDev * 0.14), 1, 5);
      var armed = false;
      var fallbackIdx = -1;

      for (var i = 1; i < halfLen; i++) {
        var prev = data[i - 1];
        var curr = data[i];

        if (prev <= 128 - hyster) {
          armed = true;
        }

        if (prev < 128 && curr >= 128) {
          var lookIdx = Math.min(i + 3, len - 1);
          var hasPositiveSlope = curr > prev && data[lookIdx] >= curr;

          if (fallbackIdx < 0) {
            fallbackIdx = i;
          }

          if (armed && (hasPositiveSlope || data[lookIdx] > prev)) {
            var span = curr - prev;
            var frac = span > 0 ? (128 - prev) / span : 0;
            return { index: i, frac: clamp(frac, 0, 1) };
          }
        }
      }

      if (fallbackIdx >= 0) {
        var fp = data[fallbackIdx - 1];
        var fc = data[fallbackIdx];
        var fspan = fc - fp;
        return {
          index: fallbackIdx,
          frac: fspan > 0 ? clamp((128 - fp) / fspan, 0, 1) : 0
        };
      }

      return { index: 0, frac: 0 };
    }

    _drawOscilloscope(ctx, x, y, w, h, pal, now) {
      var midY = y + h * 0.5;
      var hasSignal = false;
      var maxDev = 0;

      if (this.analyser && this.timeData) {
        this.analyser.getByteTimeDomainData(this.timeData);
        var td = this.timeData;
        for (var i = 0; i < td.length; i++) {
          var dev = Math.abs(td[i] - 128);
          if (dev > maxDev) maxDev = dev;
        }
        hasSignal = maxDev > 1.5;
      }

      if (!hasSignal) {
        this._drawStandbyBeam(ctx, x, y, w, h, midY, pal, now);
        return;
      }

      var data = this.timeData;
      var trigger = this._findRisingZeroCrossing(data, maxDev);
      var startIdx = trigger.index;
      var subFrac = trigger.frac;

      var halfLen = Math.floor(data.length * 0.5);
      var sampleCount = Math.min(halfLen, data.length - startIdx - 1);
      if (sampleCount < 2) {
        this._drawStandbyBeam(ctx, x, y, w, h, midY, pal, now);
        return;
      }

      var ampScale = h * 0.45;
      var minY = y + 2;
      var maxY = y + h - 2;
      var stepX = w / (sampleCount - 1);

      var buildTracePath = function () {
        ctx.beginPath();
        for (var k = 0; k < sampleCount; k++) {
          var idx = startIdx + k;
          var s0 = data[idx];
          var s1 = data[idx + 1];
          // Sub-sample interpolation locks waveform horizontally without 1-sample jitter
          var interp = s0 + (s1 - s0) * subFrac;
          var norm = (interp - 128) / 128;
          var px = x + k * stepX;
          var py = clamp(midY - norm * ampScale, minY, maxY);
          if (k === 0) {
            ctx.moveTo(px, py);
          } else {
            ctx.lineTo(px, py);
          }
        }
      };

      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Outer phosphor bloom pass
      ctx.strokeStyle = pal.glow;
      ctx.lineWidth = 3.2;
      ctx.globalAlpha = 0.32;
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = 10;
      buildTracePath();
      ctx.stroke();

      // Hot crisp core trace pass
      ctx.strokeStyle = pal.trace;
      ctx.lineWidth = 1.85;
      ctx.globalAlpha = 0.96;
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = 5;
      buildTracePath();
      ctx.stroke();

      ctx.restore();
    }

    _drawStandbyBeam(ctx, x, y, w, h, midY, pal, now) {
      var t = now * 0.001;
      // Gentle breathing standby ripple + travelling tiny oscilloscope heartbeat
      var breath = 0.55 + 0.45 * Math.sin(t * 2.1);
      var pulseCenter = ((t * 0.24) % 1.3) - 0.15;
      var segments = Math.max(48, Math.min(140, Math.floor(w / 3)));
      var maxMicroAmp = clamp(h * 0.045, 1.5, 4.0);

      var buildIdlePath = function () {
        ctx.beginPath();
        for (var i = 0; i <= segments; i++) {
          var u = i / segments;
          var px = x + u * w;
          var dist = u - pulseCenter;
          var envelope = Math.exp(-(dist * dist) / 0.0022);
          var ripple = Math.sin(u * Math.PI * 10 - t * 3.0) * 0.45 * breath;
          var heartbeat = Math.sin(dist * 38) * envelope * maxMicroAmp;
          var py = midY + ripple + heartbeat;
          if (i === 0) {
            ctx.moveTo(px, py);
          } else {
            ctx.lineTo(px, py);
          }
        }
      };

      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Soft standby phosphor halo
      ctx.strokeStyle = pal.glow;
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = 0.18 + 0.08 * breath;
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = 8;
      buildIdlePath();
      ctx.stroke();

      // Calm center phosphor beam
      ctx.strokeStyle = pal.trace;
      ctx.lineWidth = 1.35;
      ctx.globalAlpha = 0.62 + 0.16 * breath;
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = 4;
      buildIdlePath();
      ctx.stroke();

      ctx.restore();
    }

    _drawScanlines(ctx, w, h) {
      ctx.save();
      if (this._scanlinePattern) {
        ctx.fillStyle = this._scanlinePattern;
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        for (var sy = 0; sy < h; sy += 3) {
          ctx.fillRect(0, sy, w, 1);
        }
      }
      ctx.restore();
    }

    _drawHud(ctx, w, h, padX, hudTopH, hudBottomH, pal, now) {
      var tel = this.telemetry;
      var fontSize = clamp(Math.round(h * 0.086), 9, 11);
      var badgeFontSize = Math.max(8, fontSize - 1);
      var topY = Math.round(hudTopH * 0.52);
      var bottomY = Math.round(h - hudBottomH * 0.46);

      ctx.save();
      ctx.shadowBlur = 0;
      ctx.textBaseline = 'middle';

      // --- TOP-RIGHT: BPM / SWING ---
      var bpmVal = isFinite(Number(tel.bpm)) ? Math.round(Number(tel.bpm)) : 92;
      var swingVal = isFinite(Number(tel.swing)) ? Math.round(Number(tel.swing)) : 0;
      var rightCursor = w - padX;

      ctx.font = '600 ' + fontSize + 'px ' + FONT_STACK;
      ctx.textAlign = 'right';

      var swingText = swingVal + '%';
      ctx.fillStyle = pal.text;
      ctx.fillText(swingText, rightCursor, topY);
      rightCursor -= ctx.measureText(swingText).width + 3;

      ctx.fillStyle = pal.dimText;
      ctx.fillText('SWG', rightCursor, topY);
      rightCursor -= ctx.measureText('SWG').width + 8;

      var bpmText = String(bpmVal);
      ctx.fillStyle = pal.text;
      ctx.fillText(bpmText, rightCursor, topY);
      rightCursor -= ctx.measureText(bpmText).width + 3;

      ctx.fillStyle = pal.dimText;
      ctx.fillText('BPM', rightCursor, topY);
      var topRightLeftEdge = rightCursor - ctx.measureText('BPM').width;

      // --- TOP-LEFT: MODE BADGE + ACTIVE PRESET ---
      var badgeText = MODE_BADGES[this.mode] || 'DUAL';
      ctx.font = '700 ' + badgeFontSize + 'px ' + FONT_STACK;
      ctx.textAlign = 'left';
      var badgeTextW = ctx.measureText(badgeText).width;
      var badgePadX = 4;
      var badgeW = badgeTextW + badgePadX * 2;
      var badgeH = badgeFontSize + 4;
      var badgeX = padX;
      var badgeY = Math.round(topY - badgeH * 0.5);

      drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 2.5);
      ctx.fillStyle = pal.badgeBg;
      ctx.fill();
      ctx.strokeStyle = pal.badgeBorder;
      ctx.lineWidth = 0.85;
      ctx.stroke();

      ctx.fillStyle = pal.text;
      ctx.fillText(badgeText, badgeX + badgePadX, topY + 0.5);

      var presetX = badgeX + badgeW + 6;
      var maxPresetW = Math.max(0, topRightLeftEdge - presetX - 10);
      var rawPreset = tel.presetName ? String(tel.presetName).toUpperCase() : 'INIT PATTERN';
      ctx.font = '600 ' + fontSize + 'px ' + FONT_STACK;
      var presetLabel = truncateText(ctx, rawPreset, maxPresetW);
      if (presetLabel) {
        ctx.fillStyle = pal.text;
        ctx.fillText(presetLabel, presetX, topY);
      }

      // --- BOTTOM-RIGHT: LIVE NOTE / RUN / STOP INDICATOR ---
      var isPlaying = Boolean(tel.isPlaying);
      var statusLabel = isPlaying ? 'RUN' : 'STOP';
      var noteVal = tel.activeNote && String(tel.activeNote).trim() ? String(tel.activeNote).trim().toUpperCase() : '---';
      var noteActive = noteVal !== '---' && noteVal !== '-';

      var bRight = w - padX;
      ctx.font = '700 ' + fontSize + 'px ' + FONT_STACK;
      ctx.textAlign = 'right';
      ctx.fillStyle = isPlaying ? pal.trace : pal.dimText;
      ctx.fillText(statusLabel, bRight, bottomY);
      bRight -= ctx.measureText(statusLabel).width + 5;

      // Status LED dot
      var dotR = Math.max(2.3, fontSize * 0.25);
      var dotX = bRight - dotR;
      ctx.beginPath();
      ctx.arc(dotX, bottomY - 0.5, dotR, 0, Math.PI * 2);
      if (isPlaying) {
        var pulseAlpha = 0.72 + 0.28 * Math.sin(now * 0.008);
        ctx.fillStyle = pal.trace;
        ctx.globalAlpha = pulseAlpha;
        ctx.shadowColor = pal.glow;
        ctx.shadowBlur = 6;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      } else {
        ctx.strokeStyle = pal.dimText;
        ctx.lineWidth = 1;
        ctx.stroke();
        if (tel.audioReady) {
          ctx.fillStyle = pal.dimText;
          ctx.globalAlpha = 0.35;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
      bRight = dotX - dotR - 8;

      ctx.font = '600 ' + fontSize + 'px ' + FONT_STACK;
      ctx.fillStyle = noteActive ? pal.trace : pal.text;
      if (noteActive) {
        ctx.shadowColor = pal.glow;
        ctx.shadowBlur = 4;
      }
      ctx.fillText(noteVal, bRight, bottomY);
      ctx.shadowBlur = 0;
      bRight -= ctx.measureText(noteVal).width + 3;

      ctx.fillStyle = pal.dimText;
      ctx.fillText('NOTE', bRight, bottomY);
      var bottomRightLeftEdge = bRight - ctx.measureText('NOTE').width;

      // --- BOTTOM-LEFT: WAVE / CUTOFF / RES ---
      var waveText = formatWaveform(tel.waveform);
      var cutText = formatCutoff(tel.cutoff);
      var resText = formatResonance(tel.resonance);

      var bLeft = padX;
      ctx.textAlign = 'left';
      ctx.font = '600 ' + fontSize + 'px ' + FONT_STACK;

      var drawPair = function (label, value, gapAfter) {
        var needed = (label ? ctx.measureText(label).width + 3 : 0) + ctx.measureText(value).width;
        if (bLeft + needed > bottomRightLeftEdge - 8) return false;
        if (label) {
          ctx.fillStyle = pal.dimText;
          ctx.fillText(label, bLeft, bottomY);
          bLeft += ctx.measureText(label).width + 3;
        }
        ctx.fillStyle = pal.text;
        ctx.fillText(value, bLeft, bottomY);
        bLeft += ctx.measureText(value).width + gapAfter;
        return true;
      };

      drawPair('WAVE', waveText, 8);
      drawPair('CUT', cutText, 8);
      drawPair('RES', resText, 0);

      ctx.restore();
    }

    destroy() {
      this.stop();
      this.analyser = null;
      this.timeData = null;
      this.freqData = null;
      this._logBands = null;
      this._scanlinePattern = null;
    }
  }

  OledVisualizer.THEMES = THEMES;
  TR808.OledVisualizer = OledVisualizer;
})(window.TR808 = window.TR808 || {});
