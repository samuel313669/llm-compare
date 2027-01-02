// ============================================================================
// Module 6: Telemetry Metrics Tracker, A/B Mode Comparison & Real-Time Chart
// Pure Canvas 2D API, zero external dependencies
// Exposes global.TrafficMetrics = { createTracker, renderQueueChart }
// ============================================================================
(function (global) {
  'use strict';

  const SAMPLE_INTERVAL = 0.5;   // Sample every 0.5 simulated seconds
  const WINDOW_SECONDS = 180;    // Rolling 180s history window
  const MAX_POINTS = 360;        // Max points in rolling window (180s / 0.5s)
  const THROUGHPUT_WINDOW = 30;  // Rolling 30s throughput rate window
  const READY_DURATION = 5;      // Minimum seconds before A/B bucket is ready

  // Palette constants matching the dark slate telemetry UI
  const THEME = {
    bgTop: '#0d1526',
    bgBottom: '#0b1220',
    border: 'rgba(148, 163, 184, 0.14)',
    gridH: 'rgba(148, 163, 184, 0.10)',
    gridV: 'rgba(148, 163, 184, 0.05)',
    axisLine: 'rgba(148, 163, 184, 0.22)',
    axisText: '#64748b',
    mutedText: '#94a3b8',
    avgLine: 'rgba(148, 163, 184, 0.55)',
    avgPillBg: 'rgba(15, 23, 42, 0.85)',
    avgPillBorder: 'rgba(148, 163, 184, 0.28)',
    avgPillText: '#cbd5e1',
    fixed: {
      stroke: '#f59e0b',
      glow: 'rgba(245, 158, 11, 0.22)',
      areaTop: 'rgba(245, 158, 11, 0.30)',
      areaMid: 'rgba(245, 158, 11, 0.09)',
      areaBot: 'rgba(245, 158, 11, 0.01)',
      divider: 'rgba(245, 158, 11, 0.55)',
      pillBg: 'rgba(245, 158, 11, 0.22)',
      pillBorder: 'rgba(245, 158, 11, 0.72)',
      pillText: '#fcd34d',
      label: '固定'
    },
    adaptive: {
      stroke: '#10b981',
      glow: 'rgba(16, 185, 129, 0.22)',
      areaTop: 'rgba(16, 185, 129, 0.32)',
      areaMid: 'rgba(16, 185, 129, 0.09)',
      areaBot: 'rgba(16, 185, 129, 0.01)',
      divider: 'rgba(16, 185, 129, 0.58)',
      pillBg: 'rgba(16, 185, 129, 0.22)',
      pillBorder: 'rgba(16, 185, 129, 0.74)',
      pillText: '#6ee7b7',
      label: 'AI'
    }
  };

  function toFinite(val, fallback) {
    return typeof val === 'number' && isFinite(val) ? val : fallback;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function normalizeMode(mode) {
    return mode === 'adaptive' ? 'adaptive' : 'fixed';
  }

  function getCongestionStatus(queue) {
    if (queue < 6) {
      return { level: 'smooth', label: '畅通' };
    }
    if (queue < 14) {
      return { level: 'moderate', label: '缓行' };
    }
    return { level: 'congested', label: '拥堵' };
  }

  function createModeBucket() {
    return {
      durationSec: 0,
      queueIntegral: 0,
      waitIntegral: 0,
      completedWaitSum: 0,
      completedCount: 0,
      throughputDelta: 0
    };
  }

  function summarizeBucket(bucket) {
    const d = bucket.durationSec;
    if (d <= 0) {
      return {
        duration: 0,
        avgQueue: 0,
        avgWait: 0,
        ratePerMin: 0,
        ready: false
      };
    }
    // Little's Law (W = L / lambda = queueIntegral / throughputDelta) attributes delay
    // strictly to the mode in which vehicles actually waited, preventing cross-mode debt bias.
    const segAvgWait =
      bucket.throughputDelta >= 3
        ? bucket.queueIntegral / bucket.throughputDelta
        : (bucket.completedCount > 0
            ? bucket.completedWaitSum / bucket.completedCount
            : bucket.waitIntegral / d);
    return {
      duration: d,
      avgQueue: bucket.queueIntegral / d,
      avgWait: segAvgWait,
      ratePerMin: (bucket.throughputDelta / d) * 60,
      ready: d >= READY_DURATION
    };
  }

  // --------------------------------------------------------------------------
  // 1. Real-Time Telemetry & A/B Comparison Tracker
  // --------------------------------------------------------------------------
  function createTracker() {
    let history = [];
    let modeMarkers = [];
    let buckets = {
      fixed: createModeBucket(),
      adaptive: createModeBucket()
    };

    let hasRecorded = false;
    let lastMode = null;
    let lastSimTime = 0;
    let lastSampleTime = -Infinity;
    let lastThroughput = 0;
    let lastCompletedCount = 0;
    let lastCompletedWaitSum = 0;
    let pendingModeSync = false;

    let latest = {
      simTime: 0,
      throughput: 0,
      currentQueue: 0,
      avgWaitTime: 0,
      vehicleCount: 0,
      ambulanceThroughput: 0
    };

    function pruneWindows(nowT) {
      const cutoff = nowT - WINDOW_SECONDS;
      if (cutoff > 0) {
        while (history.length > 0 && history[0].t < cutoff - 1e-9) {
          history.shift();
        }
        while (modeMarkers.length > 0 && modeMarkers[0].t < cutoff - 1e-9) {
          modeMarkers.shift();
        }
      }
      while (history.length > MAX_POINTS) {
        history.shift();
      }
    }

    function pushPoint(t, queue, avgWait, mode, throughput) {
      if (history.length > 0) {
        const prev = history[history.length - 1];
        if (Math.abs(prev.t - t) < 1e-6 && prev.mode === mode) {
          prev.queue = queue;
          prev.avgWait = avgWait;
          prev.throughput = throughput;
          return;
        }
      }
      history.push({
        t: t,
        queue: queue,
        avgWait: avgWait,
        mode: mode,
        throughput: throughput
      });
      pruneWindows(t);
    }

    function pushMarker(t, mode) {
      if (modeMarkers.length > 0) {
        const prev = modeMarkers[modeMarkers.length - 1];
        if (Math.abs(prev.t - t) < 1e-6 && prev.mode === mode) {
          return;
        }
      }
      modeMarkers.push({ t: t, mode: mode });
      pruneWindows(t);
    }

    function onModeChange(simTime, newMode) {
      if (newMode !== 'fixed' && newMode !== 'adaptive') return;
      const t = Math.max(0, toFinite(simTime, latest.simTime));
      if (newMode === lastMode) return;

      lastMode = newMode;
      pushMarker(t, newMode);

      if (hasRecorded) {
        pushPoint(
          Math.max(t, latest.simTime),
          latest.currentQueue,
          latest.avgWaitTime,
          newMode,
          latest.throughput
        );
        lastSampleTime = Math.max(t, latest.simTime);
      }
      pendingModeSync = true;
    }

    function record(simStats, signalSnapshot, dt) {
      const stats = simStats && typeof simStats === 'object' ? simStats : {};
      const snap = signalSnapshot && typeof signalSnapshot === 'object' ? signalSnapshot : {};

      const simTime = Math.max(0, toFinite(stats.simTime, latest.simTime));
      const throughput = Math.max(0, toFinite(stats.throughput, latest.throughput));
      const currentQueue = Math.max(0, toFinite(stats.currentQueue, latest.currentQueue));
      const avgWaitTime = Math.max(0, toFinite(stats.avgWaitTime, latest.avgWaitTime));
      const vehicleCount = Math.max(0, toFinite(stats.vehicleCount, latest.vehicleCount));
      const ambulanceThroughput = Math.max(0, toFinite(stats.ambulanceThroughput, latest.ambulanceThroughput));
      const completedCount = Math.max(0, toFinite(stats.completedCount, lastCompletedCount));
      const completedWaitSum = Math.max(0, toFinite(stats.completedWaitSum, lastCompletedWaitSum));
      const mode = normalizeMode(snap.mode || lastMode);

      // Resolve effective dt
      let stepDt = toFinite(dt, NaN);
      if (!isFinite(stepDt) || stepDt < 0) {
        stepDt = hasRecorded ? Math.max(0, simTime - lastSimTime) : 0;
      }

      // Compute incremental deltas safely
      let dThroughput = 0;
      let dCompleted = 0;
      let dWaitSum = 0;
      if (!hasRecorded) {
        if (stepDt > 0 && simTime <= stepDt + 1e-6) {
          dThroughput = throughput;
          dCompleted = completedCount;
          dWaitSum = completedWaitSum;
        }
      } else {
        dThroughput = Math.max(0, throughput - lastThroughput);
        dCompleted = Math.max(0, completedCount - lastCompletedCount);
        dWaitSum = Math.max(0, completedWaitSum - lastCompletedWaitSum);
      }

      // Detect mode change directly if onModeChange() was not called beforehand
      let modeChangedHere = false;
      if (lastMode === null) {
        lastMode = mode;
      } else if (mode !== lastMode) {
        lastMode = mode;
        pushMarker(simTime, mode);
        modeChangedHere = true;
      }

      // Update A/B comparison accumulators for the active mode (skip initial 8s empty-road warmup)
      if (stepDt > 0 && simTime >= 8.0) {
        const bucket = buckets[mode];
        bucket.durationSec += stepDt;
        bucket.queueIntegral += currentQueue * stepDt;
        bucket.waitIntegral += avgWaitTime * stepDt;
        bucket.completedCount += dCompleted;
        bucket.completedWaitSum += dWaitSum;
        bucket.throughputDelta += dThroughput;
      }

      // Update latest snapshot
      latest.simTime = simTime;
      latest.throughput = throughput;
      latest.currentQueue = currentQueue;
      latest.avgWaitTime = avgWaitTime;
      latest.vehicleCount = vehicleCount;
      latest.ambulanceThroughput = ambulanceThroughput;

      // Record history sample: initial point, immediate mode change, or every 0.5s
      if (!hasRecorded || history.length === 0) {
        pushPoint(simTime, currentQueue, avgWaitTime, mode, throughput);
        lastSampleTime = simTime;
        pendingModeSync = false;
      } else if (pendingModeSync) {
        const lastPt = history[history.length - 1];
        if (lastPt && lastPt.mode === mode && Math.abs(simTime - lastPt.t) < 0.05) {
          lastPt.t = simTime;
          lastPt.queue = currentQueue;
          lastPt.avgWait = avgWaitTime;
          lastPt.throughput = throughput;
          pruneWindows(simTime);
        } else {
          pushPoint(simTime, currentQueue, avgWaitTime, mode, throughput);
        }
        lastSampleTime = simTime;
        pendingModeSync = false;
      } else if (modeChangedHere) {
        pushPoint(simTime, currentQueue, avgWaitTime, mode, throughput);
        lastSampleTime = simTime;
      } else if (simTime - lastSampleTime >= SAMPLE_INTERVAL - 1e-9) {
        pushPoint(simTime, currentQueue, avgWaitTime, mode, throughput);
        // Drift-free interval stepping; snap if a coarse jump occurred
        const nextExpected = lastSampleTime + SAMPLE_INTERVAL;
        lastSampleTime = (simTime - nextExpected >= SAMPLE_INTERVAL) ? simTime : nextExpected;
      } else {
        pruneWindows(simTime);
      }

      hasRecorded = true;
      lastSimTime = simTime;
      lastThroughput = throughput;
      lastCompletedCount = completedCount;
      lastCompletedWaitSum = completedWaitSum;
    }

    function computeThroughputPerMin() {
      const nowT = latest.simTime;
      const nowTp = latest.throughput;
      if (nowT <= 1.0) return 0;

      if (nowT < THROUGHPUT_WINDOW) {
        if (history.length > 0 && history[0].t > 1e-6) {
          const span = nowT - history[0].t;
          if (span <= 1.0) return 0;
          return Math.max(0, ((nowTp - history[0].throughput) / span) * 60);
        }
        return Math.max(0, (nowTp / nowT) * 60);
      }

      const targetT = nowT - THROUGHPUT_WINDOW;
      if (history.length === 0) {
        return Math.max(0, (nowTp / nowT) * 60);
      }

      // If history does not go back 30s yet, fall back to available span
      const first = history[0];
      if (first.t >= targetT) {
        const span = nowT - first.t;
        if (span <= 1.0) return 0;
        return Math.max(0, ((nowTp - first.throughput) / span) * 60);
      }

      // Binary search for bracketing samples around targetT
      let lo = 0;
      let hi = history.length - 1;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (history[mid].t <= targetT) lo = mid;
        else hi = mid;
      }

      const pA = history[lo];
      const pB = history[hi];
      let refThroughput = pA.throughput;
      if (pB.t > pA.t + 1e-9 && targetT >= pA.t && targetT <= pB.t) {
        const ratio = (targetT - pA.t) / (pB.t - pA.t);
        refThroughput = pA.throughput + (pB.throughput - pA.throughput) * ratio;
      } else if (targetT > pB.t && nowT > pB.t + 1e-9) {
        const ratio = (targetT - pB.t) / (nowT - pB.t);
        refThroughput = pB.throughput + (nowTp - pB.throughput) * ratio;
      }

      const delta = Math.max(0, nowTp - refThroughput);
      return (delta / THROUGHPUT_WINDOW) * 60;
    }

    function getSummary() {
      let peakQueue = latest.currentQueue;
      let sumQueue = 0;
      const n = history.length;

      for (let i = 0; i < n; i++) {
        const q = history[i].queue;
        if (q > peakQueue) peakQueue = q;
        sumQueue += q;
      }

      const avgWindowQueue = n > 0 ? sumQueue / n : latest.currentQueue;
      const congestion = getCongestionStatus(latest.currentQueue);

      return {
        simTime: latest.simTime,
        throughput: latest.throughput,
        throughputPerMin: computeThroughputPerMin(),
        currentQueue: latest.currentQueue,
        avgWaitTime: latest.avgWaitTime,
        vehicleCount: latest.vehicleCount,
        ambulanceThroughput: latest.ambulanceThroughput,
        congestionLevel: congestion.level,
        congestionLabel: congestion.label,
        peakQueue: peakQueue,
        avgWindowQueue: avgWindowQueue,
        history: history.slice(),
        modeMarkers: modeMarkers.slice(),
        comparison: {
          fixed: summarizeBucket(buckets.fixed),
          adaptive: summarizeBucket(buckets.adaptive)
        }
      };
    }

    function resetComparison() {
      buckets = {
        fixed: createModeBucket(),
        adaptive: createModeBucket()
      };
    }

    function reset() {
      history = [];
      modeMarkers = [];
      resetComparison();
      hasRecorded = false;
      lastMode = null;
      lastSimTime = 0;
      lastSampleTime = -Infinity;
      lastThroughput = 0;
      lastCompletedCount = 0;
      lastCompletedWaitSum = 0;
      pendingModeSync = false;
      latest = {
        simTime: 0,
        throughput: 0,
        currentQueue: 0,
        avgWaitTime: 0,
        vehicleCount: 0,
        ambulanceThroughput: 0
      };
    }

    return {
      record: record,
      onModeChange: onModeChange,
      getSummary: getSummary,
      resetComparison: resetComparison,
      reset: reset
    };
  }

  // --------------------------------------------------------------------------
  // 2. Canvas 2D Real-Time Queue Telemetry Chart Renderer
  // --------------------------------------------------------------------------
  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w * 0.5, h * 0.5);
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

  function resolveCanvasSize(canvas) {
    const rawDpr = (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1;
    const dpr = clamp(rawDpr, 1, 3);

    let cssW = canvas.clientWidth;
    let cssH = canvas.clientHeight;

    if (!cssW || cssW <= 0) {
      if (canvas._tmLogicalW && canvas._tmLogicalW > 0) {
        cssW = canvas._tmLogicalW;
      } else {
        const attrW = typeof canvas.getAttribute === 'function' ? parseFloat(canvas.getAttribute('width')) : NaN;
        cssW = (isFinite(attrW) && attrW > 0) ? attrW : (canvas.width > 0 ? canvas.width : 320);
      }
    }
    if (!cssH || cssH <= 0) {
      if (canvas._tmLogicalH && canvas._tmLogicalH > 0) {
        cssH = canvas._tmLogicalH;
      } else {
        const attrH = typeof canvas.getAttribute === 'function' ? parseFloat(canvas.getAttribute('height')) : NaN;
        cssH = (isFinite(attrH) && attrH > 0) ? attrH : (canvas.height > 0 ? canvas.height : 140);
      }
    }

    canvas._tmLogicalW = cssW;
    canvas._tmLogicalH = cssH;

    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;

    return { cssW: cssW, cssH: cssH, dpr: dpr };
  }

  function formatRelativeSeconds(sec) {
    const rounded = Math.max(1, Math.round(sec));
    return '-' + rounded + 's';
  }

  function renderQueueChart(canvas, summary) {
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dims = resolveCanvasSize(canvas);
    const w = dims.cssW;
    const h = dims.cssH;
    const dpr = dims.dpr;

    const data = summary && typeof summary === 'object' ? summary : {};
    const history = Array.isArray(data.history) ? data.history : [];
    const modeMarkers = Array.isArray(data.modeMarkers) ? data.modeMarkers : [];

    // Plot area layout
    const padLeft = 30;
    const padRight = 12;
    const padTop = 22;
    const padBottom = 20;
    const plotLeft = padLeft;
    const plotRight = Math.max(plotLeft + 24, w - padRight);
    const plotTop = padTop;
    const plotBottom = Math.max(plotTop + 24, h - padBottom);
    const plotW = plotRight - plotLeft;
    const plotH = plotBottom - plotTop;

    // Determine dynamic clean Y ceiling: Math.max(12, Math.ceil(peakQueue / 4) * 4)
    let peakQ = toFinite(data.peakQueue, 0);
    for (let i = 0; i < history.length; i++) {
      if (history[i].queue > peakQ) peakQ = history[i].queue;
    }
    const yMax = Math.max(12, Math.ceil(peakQ / 4) * 4);

    function valueToY(val) {
      const clamped = clamp(val, 0, yMax);
      return plotBottom - (clamped / yMax) * plotH;
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Sleek dark slate telemetry background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, THEME.bgTop);
    bgGrad.addColorStop(1, THEME.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle inner frame border
    ctx.strokeStyle = THEME.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);

    // 2. Subtle vertical quartile gridlines
    ctx.strokeStyle = THEME.gridV;
    ctx.lineWidth = 1;
    for (let v = 1; v <= 3; v++) {
      const gx = Math.round(plotLeft + (plotW * v) / 4) + 0.5;
      ctx.beginPath();
      ctx.moveTo(gx, plotTop);
      ctx.lineTo(gx, plotBottom);
      ctx.stroke();
    }

    // 3. Horizontal gridlines + Y-axis labels (4 clean divisions)
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, Consolas, "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    const ySteps = 4;
    for (let s = 0; s <= ySteps; s++) {
      const val = Math.round((yMax * s) / ySteps);
      const gy = Math.round(plotBottom - (plotH * s) / ySteps) + 0.5;

      ctx.strokeStyle = s === 0 ? THEME.axisLine : THEME.gridH;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(plotLeft, gy);
      ctx.lineTo(plotRight, gy);
      ctx.stroke();

      ctx.fillStyle = THEME.axisText;
      ctx.fillText(String(val), plotLeft - 6, gy);
    }

    // 4. Empty / warmup state when fewer than 2 samples exist
    if (history.length < 2) {
      // Draw default X-axis labels
      ctx.fillStyle = THEME.axisText;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText('-180s', plotLeft, plotBottom + 5);
      ctx.textAlign = 'center';
      ctx.fillText('-90s', plotLeft + plotW * 0.5, plotBottom + 5);
      ctx.textAlign = 'right';
      ctx.fillText('现在', plotRight, plotBottom + 5);

      // Clean centered status pill
      const msg = '采集车流数据中...';
      ctx.font = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(msg).width;
      const pillW = tw + 26;
      const pillH = 24;
      const pillX = plotLeft + (plotW - pillW) * 0.5;
      const pillY = plotTop + (plotH - pillH) * 0.5;

      drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 12);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Tiny cyan telemetry dot
      ctx.beginPath();
      ctx.arc(pillX + 11, pillY + pillH * 0.5, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();

      ctx.fillStyle = THEME.mutedText;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(msg, pillX + 19, pillY + pillH * 0.5 + 0.5);

      ctx.restore();
      return;
    }

    // 5. Compute X-axis time domain (rightmost point always anchored to plotRight)
    const lastPtRaw = history[history.length - 1];
    const firstPtRaw = history[0];
    const tMax = lastPtRaw.t;
    let tMin;
    if (tMax >= WINDOW_SECONDS) {
      tMin = tMax - WINDOW_SECONDS;
    } else {
      tMin = Math.min(firstPtRaw.t, tMax - 0.5);
    }
    const tSpan = Math.max(0.5, tMax - tMin);

    function timeToX(t) {
      const ratio = clamp((t - tMin) / tSpan, 0, 1);
      return plotLeft + ratio * plotW;
    }

    // Draw X-axis time span labels
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, Consolas, "Segoe UI", sans-serif';
    ctx.fillStyle = THEME.axisText;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(formatRelativeSeconds(tSpan), plotLeft, plotBottom + 5);
    if (tSpan >= 4 && plotW >= 150) {
      ctx.textAlign = 'center';
      ctx.fillText(formatRelativeSeconds(tSpan * 0.5), plotLeft + plotW * 0.5, plotBottom + 5);
    }
    ctx.textAlign = 'right';
    ctx.fillText('现在', plotRight, plotBottom + 5);

    // Map all history points to screen coordinates
    const mapped = new Array(history.length);
    for (let i = 0; i < history.length; i++) {
      const pt = history[i];
      mapped[i] = {
        x: timeToX(pt.t),
        y: valueToY(pt.queue),
        t: pt.t,
        queue: pt.queue,
        mode: normalizeMode(pt.mode)
      };
    }

    // 6. Group contiguous mode runs for seamless segment-by-segment area fills & strokes
    const runs = [];
    for (let i = 1; i < mapped.length; i++) {
      const prev = mapped[i - 1];
      const curr = mapped[i];
      // Segment [prev -> curr] ran under prev.mode until curr
      const segMode = prev.mode;
      if (runs.length === 0 || runs[runs.length - 1].mode !== segMode) {
        runs.push({ mode: segMode, points: [prev, curr] });
      } else {
        runs[runs.length - 1].points.push(curr);
      }
    }

    // Draw area gradient fills per run
    for (let r = 0; r < runs.length; r++) {
      const run = runs[r];
      const pts = run.points;
      if (pts.length < 2) continue;
      const palette = run.mode === 'adaptive' ? THEME.adaptive : THEME.fixed;

      const areaGrad = ctx.createLinearGradient(0, plotTop, 0, plotBottom);
      areaGrad.addColorStop(0, palette.areaTop);
      areaGrad.addColorStop(0.55, palette.areaMid);
      areaGrad.addColorStop(1, palette.areaBot);

      ctx.beginPath();
      ctx.moveTo(pts[0].x, plotBottom);
      for (let j = 0; j < pts.length; j++) {
        ctx.lineTo(pts[j].x, pts[j].y);
      }
      ctx.lineTo(pts[pts.length - 1].x, plotBottom);
      ctx.closePath();
      ctx.fillStyle = areaGrad;
      ctx.fill();
    }

    // 7. Draw horizontal dashed average line (均值) behind the curve
    let avgQ = toFinite(data.avgWindowQueue, NaN);
    if (!isFinite(avgQ)) {
      let sum = 0;
      for (let i = 0; i < history.length; i++) sum += history[i].queue;
      avgQ = sum / history.length;
    }
    const avgY = Math.round(valueToY(avgQ)) + 0.5;

    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = THEME.avgLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotLeft, avgY);
    ctx.lineTo(plotRight, avgY);
    ctx.stroke();
    ctx.restore();

    // 8. Draw mode-change dashed vertical divider lines & compact top pills (固定 / AI)
    const placedPills = [];
    ctx.font = '600 9.5px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

    for (let m = 0; m < modeMarkers.length; m++) {
      const marker = modeMarkers[m];
      if (!marker || marker.t < tMin - 1e-6 || marker.t > tMax + 1e-6) continue;
      const mx = Math.round(timeToX(marker.t)) + 0.5;
      const mMode = normalizeMode(marker.mode);
      const palette = mMode === 'adaptive' ? THEME.adaptive : THEME.fixed;

      // Dashed vertical divider
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = palette.divider;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(mx, plotTop);
      ctx.lineTo(mx, plotBottom);
      ctx.stroke();
      ctx.restore();

      // Compact pill tag near top of chart (avoid overlap with previously placed pills)
      const tag = palette.label;
      const pillW = Math.ceil(ctx.measureText(tag).width) + 10;
      const pillH = 14;
      const pillX = clamp(mx - pillW * 0.5, plotLeft + 1, plotRight - pillW - 1);
      const pillY = 4;

      let overlaps = false;
      for (let p = 0; p < placedPills.length; p++) {
        const other = placedPills[p];
        if (pillX < other.right + 3 && pillX + pillW > other.left - 3) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) {
        placedPills.push({ left: pillX, right: pillX + pillW });

        // Tiny connector tick from pill bottom to plotTop
        ctx.strokeStyle = palette.divider;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(mx, pillY + pillH);
        ctx.lineTo(mx, plotTop);
        ctx.stroke();

        drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 7);
        ctx.fillStyle = palette.pillBg;
        ctx.fill();
        ctx.strokeStyle = palette.pillBorder;
        ctx.lineWidth = 0.9;
        ctx.stroke();

        ctx.fillStyle = palette.pillText;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, pillX + pillW * 0.5, pillY + pillH * 0.5 + 0.5);
      }
    }

    // 9. Draw soft under-glow + crisp curve strokes per run
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (let r = 0; r < runs.length; r++) {
      const run = runs[r];
      const pts = run.points;
      if (pts.length < 2) continue;
      const palette = run.mode === 'adaptive' ? THEME.adaptive : THEME.fixed;

      // Soft outer glow stroke
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let j = 1; j < pts.length; j++) {
        ctx.lineTo(pts[j].x, pts[j].y);
      }
      ctx.strokeStyle = palette.glow;
      ctx.lineWidth = 4.5;
      ctx.stroke();

      // Crisp core stroke
      ctx.strokeStyle = palette.stroke;
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }

    // 9b. Compact average pill tag drawn above the curve for crisp legibility
    const avgLabel = '均值 ' + avgQ.toFixed(1);
    ctx.font = '9.5px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
    const avgTextW = ctx.measureText(avgLabel).width;
    const avgPillW = avgTextW + 10;
    const avgPillH = 14;
    const avgPillX = plotLeft + 4;
    const avgPillY = avgY - avgPillH - 3 >= plotTop + 1 ? avgY - avgPillH - 3 : Math.min(plotBottom - avgPillH - 2, avgY + 3);

    drawRoundedRect(ctx, avgPillX, avgPillY, avgPillW, avgPillH, 4);
    ctx.fillStyle = THEME.avgPillBg;
    ctx.fill();
    ctx.strokeStyle = THEME.avgPillBorder;
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.fillStyle = THEME.avgPillText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(avgLabel, avgPillX + 5, avgPillY + avgPillH * 0.5 + 0.5);

    // 10. Glowing live marker dot + numeric badge at the rightmost current queue point
    const last = mapped[mapped.length - 1];
    const livePalette = last.mode === 'adaptive' ? THEME.adaptive : THEME.fixed;

    // Outer ambient glow halo
    ctx.beginPath();
    ctx.arc(last.x, last.y, 9, 0, Math.PI * 2);
    ctx.fillStyle = livePalette.glow;
    ctx.fill();

    // Mid ring
    ctx.beginPath();
    ctx.arc(last.x, last.y, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = livePalette.areaTop;
    ctx.fill();

    // Bright core dot
    ctx.beginPath();
    ctx.arc(last.x, last.y, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = livePalette.stroke;
    ctx.fill();

    // Crisp white specular center
    ctx.beginPath();
    ctx.arc(last.x, last.y, 1.3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Live numeric badge positioned neatly to the left of the live dot
    const liveValText = String(Math.round(last.queue));
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, "Segoe UI", sans-serif';
    const badgeTextW = ctx.measureText(liveValText).width;
    const badgeW = Math.max(22, Math.ceil(badgeTextW) + 10);
    const badgeH = 17;
    const badgeX = Math.max(plotLeft + 2, last.x - badgeW - 9);
    const badgeY = clamp(last.y - badgeH * 0.5, plotTop + 2, plotBottom - badgeH - 2);

    drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 5);
    ctx.fillStyle = 'rgba(11, 18, 32, 0.92)';
    ctx.fill();
    ctx.strokeStyle = livePalette.stroke;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(liveValText, badgeX + badgeW * 0.5, badgeY + badgeH * 0.5 + 0.5);

    ctx.restore();
  }

  global.TrafficMetrics = {
    createTracker: createTracker,
    renderQueueChart: renderQueueChart
  };
})(typeof window !== 'undefined' ? window : globalThis);
