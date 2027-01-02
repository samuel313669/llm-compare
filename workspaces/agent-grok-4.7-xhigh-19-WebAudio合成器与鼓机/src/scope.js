(function (global) {
  const TR808 = (global.TR808 = global.TR808 || {});

  const BG = '#03140c';
  const WAVE = '#d7ff9a';
  const WAVE_GLOW = 'rgba(215, 255, 154, 0.55)';
  const WAVE_IDLE = 'rgba(122, 176, 92, 0.72)';
  const SPEC = '#ffbf4a';
  const SPEC_IDLE = 'rgba(196, 132, 48, 0.42)';
  const GRID = 'rgba(86, 150, 78, 0.18)';
  const MIN_W = 240;
  const MIN_H = 80;
  const WAVE_RATIO = 0.6;

  let timeBytes = null;
  let freqBytes = null;
  let activeScope = null;

  function clamp(value, min, max) {
    if (typeof TR808.clamp === 'function') return TR808.clamp(value, min, max);
    return Math.min(max, Math.max(min, value));
  }

  function deviceRatio() {
    const dpr = global.devicePixelRatio;
    return typeof dpr === 'number' && dpr > 0 ? dpr : 1;
  }

  function ensureByteBuffers(analyser) {
    const timeLen = analyser && analyser.fftSize ? analyser.fftSize : 2048;
    const freqLen = analyser && analyser.frequencyBinCount
      ? analyser.frequencyBinCount
      : Math.floor(timeLen / 2);
    if (!timeBytes || timeBytes.length !== timeLen) timeBytes = new Uint8Array(timeLen);
    if (!freqBytes || freqBytes.length !== freqLen) freqBytes = new Uint8Array(freqLen);
  }

  function resizeScopeCanvas(canvas) {
    const dpr = deviceRatio();
    canvas.style.width = '100%';
    canvas.style.maxWidth = '100%';
    if (!canvas.style.height) canvas.style.height = '148px';

    let cssW = canvas.clientWidth;
    let cssH = canvas.clientHeight;
    if (!cssW || !cssH) {
      const parent = canvas.parentElement;
      cssW = (parent && parent.clientWidth) || MIN_W;
      cssH = cssH || 148;
    }

    cssW = Math.max(cssW, MIN_W);
    cssH = Math.max(cssH, MIN_H);

    const bufW = Math.max(MIN_W, Math.round(cssW * dpr));
    const bufH = Math.max(MIN_H, Math.round(cssH * dpr));
    if (canvas.width !== bufW || canvas.height !== bufH) {
      canvas.width = bufW;
      canvas.height = bufH;
    }

    return { dpr: dpr, width: canvas.width, height: canvas.height };
  }

  function sampleTime(data, index, count) {
    if (!data || !data.length) return 128;
    if (count <= 1) return data[0];
    const t = (index / (count - 1)) * (data.length - 1);
    const i = Math.floor(t);
    const f = t - i;
    const a = data[i];
    const b = data[Math.min(i + 1, data.length - 1)];
    return a + (b - a) * f;
  }

  function logSpectrumLevel(data, bar, bars) {
    if (!data || !data.length) return 0;
    const n = data.length;
    const minBin = 1;
    const maxBin = Math.max(minBin + 1, n - 1);
    const start = Math.floor(minBin * Math.pow(maxBin / minBin, bar / bars));
    const end = Math.max(start + 1, Math.floor(minBin * Math.pow(maxBin / minBin, (bar + 1) / bars)));
    let peak = 0;
    let sum = 0;
    let count = 0;
    for (let i = start; i < end && i < n; i += 1) {
      const v = data[i];
      if (v > peak) peak = v;
      sum += v;
      count += 1;
    }
    const avg = count ? sum / count : 0;
    return clamp((peak * 0.72 + avg * 0.28) / 255, 0, 1);
  }

  function paintBackdrop(ctx, width, height) {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(
      width * 0.5,
      height * 0.38,
      height * 0.08,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    );
    glow.addColorStop(0, 'rgba(28, 72, 38, 0.28)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }

  function paintGrid(ctx, width, height, waveBottom) {
    ctx.save();
    ctx.strokeStyle = GRID;
    ctx.lineWidth = Math.max(1, Math.round(width / 640));
    ctx.beginPath();
    const midY = waveBottom * 0.5;
    ctx.moveTo(0, midY);
    ctx.lineTo(width, midY);
    for (let i = 1; i < 8; i += 1) {
      const x = (width * i) / 8;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, waveBottom);
    }
    ctx.moveTo(0, waveBottom);
    ctx.lineTo(width, waveBottom);
    ctx.stroke();
    ctx.restore();
  }

  function paintWaveform(ctx, width, waveBottom, data, live, now) {
    const padX = Math.max(4, width * 0.012);
    const padY = Math.max(4, waveBottom * 0.08);
    const plotW = Math.max(1, width - padX * 2);
    const plotH = Math.max(1, waveBottom - padY * 2);
    const points = Math.max(64, Math.min(512, Math.floor(plotW)));
    const xs = new Array(points);
    const ys = new Array(points);
    const idle = !live;
    const phase = now * 0.0016;

    for (let i = 0; i < points; i += 1) {
      let amp;
      if (idle) {
        const xNorm = i / (points - 1);
        amp = 128
          + Math.sin(xNorm * Math.PI * 4 + phase) * 7
          + Math.sin(xNorm * Math.PI * 11 - phase * 1.7) * 2.4;
      } else {
        amp = sampleTime(data, i, points);
      }
      xs[i] = padX + (i / (points - 1)) * plotW;
      ys[i] = padY + (1 - amp / 255) * plotH;
    }

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = idle ? WAVE_IDLE : WAVE;
    ctx.shadowColor = idle ? 'rgba(122, 176, 92, 0.45)' : WAVE_GLOW;
    ctx.shadowBlur = idle ? 6 : 10;
    ctx.lineWidth = idle ? 1.4 : 2;
    ctx.beginPath();
    ctx.moveTo(xs[0], ys[0]);
    for (let i = 1; i < points - 1; i += 1) {
      const mx = (xs[i] + xs[i + 1]) * 0.5;
      const my = (ys[i] + ys[i + 1]) * 0.5;
      ctx.quadraticCurveTo(xs[i], ys[i], mx, my);
    }
    ctx.lineTo(xs[points - 1], ys[points - 1]);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.globalAlpha = idle ? 0.28 : 0.38;
    ctx.lineWidth = idle ? 3.2 : 4.4;
    ctx.stroke();
    ctx.restore();
  }

  function paintSpectrum(ctx, width, height, specTop, data, live, now) {
    const padX = Math.max(4, width * 0.012);
    const padB = Math.max(3, height * 0.04);
    const top = specTop + Math.max(3, height * 0.03);
    const bottom = height - padB;
    const plotH = Math.max(1, bottom - top);
    const bars = Math.max(24, Math.min(64, Math.floor(width / 10)));
    const gap = Math.max(1, width * 0.004);
    const innerW = Math.max(1, width - padX * 2);
    const barW = Math.max(1.5, (innerW - gap * (bars - 1)) / bars);
    const phase = now * 0.0021;

    ctx.save();
    for (let i = 0; i < bars; i += 1) {
      let level;
      if (live) {
        level = logSpectrumLevel(data, i, bars);
      } else {
        const wobble = 0.08 + 0.05 * (0.5 + 0.5 * Math.sin(phase + i * 0.37));
        level = wobble * (0.55 + 0.45 * Math.sin(i * 0.51 + 0.8));
        level = clamp(level, 0.05, 0.18);
      }
      const h = Math.max(1.5, level * plotH);
      const x = padX + i * (barW + gap);
      const y = bottom - h;
      ctx.fillStyle = live ? SPEC : SPEC_IDLE;
      ctx.shadowColor = live ? 'rgba(255, 191, 74, 0.45)' : 'rgba(196, 132, 48, 0.25)';
      ctx.shadowBlur = live ? 6 : 3;
      ctx.fillRect(x, y, barW, h);

      ctx.shadowBlur = 0;
      ctx.fillStyle = live ? 'rgba(255, 236, 176, 0.85)' : 'rgba(215, 255, 154, 0.28)';
      ctx.fillRect(x, y, barW, Math.max(1, Math.min(2.2, h * 0.18)));
    }
    ctx.restore();
  }

  function paintScanlines(ctx, width, height, dpr) {
    const step = Math.max(2, Math.round(2 * dpr));
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let y = 0; y < height; y += step) {
      ctx.fillRect(0, y, width, Math.max(1, Math.round(dpr * 0.6)));
    }
    ctx.fillStyle = 'rgba(215, 255, 154, 0.035)';
    ctx.fillRect(0, 0, width, Math.max(1, Math.round(dpr)));
    ctx.restore();
  }

  TR808.drawScopeFrame = function drawScopeFrame(ctx, canvas, analyser) {
    if (!ctx || !canvas) return;
    const size = resizeScopeCanvas(canvas);
    const width = size.width;
    const height = size.height;
    const waveBottom = Math.round(height * WAVE_RATIO);
    const now = typeof performance !== 'undefined' && performance.now
      ? performance.now()
      : Date.now();
    const live = Boolean(
      analyser
      && typeof analyser.getByteTimeDomainData === 'function'
      && typeof analyser.getByteFrequencyData === 'function'
    );

    if (live) {
      ensureByteBuffers(analyser);
      analyser.getByteTimeDomainData(timeBytes);
      analyser.getByteFrequencyData(freqBytes);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    paintBackdrop(ctx, width, height);
    paintGrid(ctx, width, height, waveBottom);
    paintWaveform(ctx, width, waveBottom, live ? timeBytes : null, live, now);
    paintSpectrum(ctx, width, height, waveBottom, live ? freqBytes : null, live, now);
    paintScanlines(ctx, width, height, size.dpr);
  };

  TR808.startScope = function startScope(canvas, getAnalyser) {
    const target = canvas || (global.document && global.document.getElementById('oled-canvas'));
    if (activeScope && typeof activeScope.stop === 'function') activeScope.stop();

    if (!target || typeof target.getContext !== 'function') {
      const noop = { stop: function stop() {} };
      activeScope = noop;
      return noop;
    }

    const ctx = target.getContext('2d');
    let rafId = 0;
    let running = true;

    function readAnalyser() {
      if (typeof getAnalyser !== 'function') return null;
      try {
        return getAnalyser() || null;
      } catch (err) {
        return null;
      }
    }

    function frame() {
      if (!running) return;
      TR808.drawScopeFrame(ctx, target, readAnalyser());
      rafId = global.requestAnimationFrame(frame);
    }

    const handle = {
      stop: function stop() {
        running = false;
        if (rafId) {
          global.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (activeScope === handle) activeScope = null;
      },
    };

    activeScope = handle;
    frame();
    return handle;
  };
})(typeof window !== 'undefined' ? window : globalThis);
