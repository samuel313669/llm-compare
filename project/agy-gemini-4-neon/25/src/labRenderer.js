(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module && module.exports && typeof require === 'function';
  const nnMod = isNode ? require('./nn.js') : (root.NeuroFlappy || {});
  const INPUT_FEATURE_LABELS = nnMod.INPUT_FEATURE_LABELS || [
    { key: 'birdY', label: '小鸟高度 Y', shortLabel: 'Y' },
    { key: 'birdVy', label: '垂直速度 Vy', shortLabel: 'Vy' },
    { key: 'pipeDx', label: '管道距离 ΔX', shortLabel: 'ΔX' },
    { key: 'gapTop', label: '上缺口 Top', shortLabel: 'Top' },
    { key: 'gapBottom', label: '下缺口 Bot', shortLabel: 'Bot' },
  ];

  const SANS_FONT = '"PingFang SC", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const MONO_FONT = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function safeNumber(v, fallback) {
    return Number.isFinite(v) ? v : (fallback !== undefined ? fallback : 0);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpRGB(c1, c2, t, alpha) {
    const k = clamp(t, 0, 1);
    const r = Math.round(lerp(c1[0], c2[0], k));
    const g = Math.round(lerp(c1[1], c2[1], k));
    const b = Math.round(lerp(c1[2], c2[2], k));
    if (alpha === undefined) {
      return `rgb(${r}, ${g}, ${b})`;
    }
    return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(3)})`;
  }

  function formatSigned(val, decimals) {
    const n = safeNumber(val, 0);
    const d = decimals !== undefined ? decimals : 2;
    const rounded = Number(n.toFixed(d));
    const clean = Object.is(rounded, -0) ? 0 : rounded;
    const prefix = clean >= 0 ? '+' : '';
    return prefix + clean.toFixed(d);
  }

  function formatCompactTick(val) {
    const n = safeNumber(val, 0);
    if (Math.abs(n - Math.round(n)) < 0.05) {
      return String(Math.round(n));
    }
    return n.toFixed(1);
  }

  function setLineDashSafe(ctx, pattern) {
    if (ctx && typeof ctx.setLineDash === 'function') {
      ctx.setLineDash(pattern);
    }
  }

  function measureTextSafe(ctx, text, fallbackCharWidth) {
    const str = String(text);
    if (ctx && typeof ctx.measureText === 'function') {
      const m = ctx.measureText(str);
      if (m && Number.isFinite(m.width)) {
        return m.width;
      }
    }
    return str.length * (fallbackCharWidth || 7);
  }

  /**
   * Standard Canvas 2D rounded rectangle path using moveTo / arcTo (no ctx.roundRect dependency).
   */
  function drawRoundedRectPath(ctx, x, y, w, h, radius) {
    const width = Math.max(0, w);
    const height = Math.max(0, h);
    const r = Math.max(0, Math.min(radius || 0, width * 0.5, height * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.arcTo(x + width, y, x + width, y + r, r);
    ctx.lineTo(x + width, y + height - r);
    ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
    ctx.lineTo(x + r, y + height);
    ctx.arcTo(x, y + height, x, y + height - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function fillStrokePill(ctx, x, y, w, h, radius, fillStyle, strokeStyle, lineWidth) {
    drawRoundedRectPath(ctx, x, y, w, h, radius);
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth || 1;
      ctx.stroke();
    }
  }

  /**
   * Paints sleek dark neuro-lab card background (#090f1e -> #0c1528) with subtle tech corner accents.
   */
  function drawLabCardBackground(ctx, width, height, theme) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, theme.bgTop);
    bgGrad.addColorStop(1, theme.bgBottom);

    drawRoundedRectPath(ctx, 0.5, 0.5, width - 1, height - 1, 10);
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Subtle radial top sheen for lab depth
    if (typeof ctx.createRadialGradient === 'function') {
      const sheen = ctx.createRadialGradient(
        width * 0.52,
        height * 0.08,
        4,
        width * 0.52,
        height * 0.15,
        Math.max(width, height) * 0.72
      );
      sheen.addColorStop(0, 'rgba(56, 189, 248, 0.07)');
      sheen.addColorStop(1, 'rgba(9, 15, 30, 0)');
      ctx.fillStyle = sheen;
      ctx.fill();
    }

    // Outer frame stroke
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subtle corner L-shaped tech brackets
    const bLen = Math.min(11, Math.max(7, Math.min(width, height) * 0.04));
    const inset = 4.5;
    ctx.strokeStyle = theme.cornerAccent;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(inset, inset + bLen);
    ctx.lineTo(inset, inset);
    ctx.lineTo(inset + bLen, inset);
    // Top-right
    ctx.moveTo(width - inset - bLen, inset);
    ctx.lineTo(width - inset, inset);
    ctx.lineTo(width - inset, inset + bLen);
    // Bottom-left
    ctx.moveTo(inset, height - inset - bLen);
    ctx.lineTo(inset, height - inset);
    ctx.lineTo(inset + bLen, height - inset);
    // Bottom-right
    ctx.moveTo(width - inset - bLen, height - inset);
    ctx.lineTo(width - inset, height - inset);
    ctx.lineTo(width - inset, height - inset - bLen);
    ctx.stroke();
  }

  function ensureCoordPool(pool, count) {
    while (pool.length < count) {
      pool.push({ x: 0, y: 0 });
    }
    return pool;
  }

  function populateColumnCoords(pool, count, x, topY, bottomY) {
    ensureCoordPool(pool, count);
    if (count <= 0) return pool;
    if (count === 1) {
      pool[0].x = x;
      pool[0].y = (topY + bottomY) * 0.5;
      return pool;
    }
    const span = bottomY - topY;
    const step = span / (count - 1);
    for (let i = 0; i < count; i++) {
      pool[i].x = x;
      pool[i].y = topY + step * i;
    }
    return pool;
  }

  function getSurvivalSeconds(entry) {
    if (!entry || typeof entry !== 'object') return 0;
    if (Number.isFinite(entry.avgSurvivalSec)) {
      return Math.max(0, entry.avgSurvivalSec);
    }
    if (Number.isFinite(entry.avgSurvivalFrames)) {
      return Math.max(0, entry.avgSurvivalFrames / 60);
    }
    if (Number.isFinite(entry.survivalSec)) {
      return Math.max(0, entry.survivalSec);
    }
    return 0;
  }

  /**
   * Computes non-overlapping X-axis tick indices (at most maxTicks labels,
   * always including first and last generation when space permits).
   */
  function computeXTickIndices(count, plotW, maxTicks) {
    if (count <= 0) return [];
    const limit = Math.max(2, maxTicks || 6);
    if (count <= limit) {
      const all = [];
      for (let i = 0; i < count; i++) all.push(i);
      return all;
    }

    const rawStep = (count - 1) / (limit - 1);
    const niceSteps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000];
    let step = Math.ceil(rawStep);
    for (let i = 0; i < niceSteps.length; i++) {
      if (niceSteps[i] >= rawStep) {
        step = niceSteps[i];
        break;
      }
    }

    const minPixelGap = 36;
    const indices = [0];
    let lastX = 0;

    // Align intermediate ticks to round 1-based generation numbers (e.g. G5, G10, G25, G50)
    const firstTick = step >= 2 ? step - 1 : step;
    for (let idx = firstTick; idx < count - 1; idx += step) {
      if (idx <= 0) continue;
      const px = (idx / (count - 1)) * plotW;
      const distToEnd = plotW - px;
      if (px - lastX >= minPixelGap && distToEnd >= minPixelGap) {
        indices.push(idx);
        lastX = px;
      }
    }

    if (indices[indices.length - 1] !== count - 1) {
      indices.push(count - 1);
    }
    return indices;
  }

  /**
   * Real-time Neural Network Topology X-Ray Renderer (default 5 -> 6 -> 1).
   * Visualizes synapse polarity (green positive / red negative), weight thickness,
   * live neuron activation glow, input feature readouts, and flap threshold decision.
   */
  class BrainRenderer {
    /**
     * @param {Object} [options={}]
     * @param {Array<{key:string, label:string, shortLabel:string}>} [options.featureLabels]
     * @param {Object} [options.theme]
     */
    constructor(options = {}) {
      const opts = options && typeof options === 'object' ? options : {};
      this.featureLabels = Array.isArray(opts.featureLabels) && opts.featureLabels.length > 0
        ? opts.featureLabels
        : INPUT_FEATURE_LABELS;

      this.theme = Object.assign({
        bgTop: '#090f1e',
        bgBottom: '#0c1528',
        border: 'rgba(56, 189, 248, 0.22)',
        cornerAccent: 'rgba(56, 189, 248, 0.55)',
        divider: 'rgba(148, 163, 184, 0.14)',
        textPrimary: '#f1f5f9',
        textSecondary: '#cbd5e1',
        textMuted: '#64748b',
        slateNode: [18, 30, 52],
        posColor: [34, 197, 94],    // #22c55e vibrant green
        negColor: [244, 63, 94],    // #f43f5e vibrant red
        cyanColor: [56, 189, 248],  // #38bdf8 electric cyan
        goldColor: [251, 191, 36],  // #fbbf24 amber gold
      }, opts.theme || {});

      this._inNodes = [];
      this._hidNodes = [];
      this._outNodes = [];
    }

    /**
     * Renders a neural network topology snapshot onto the supplied Canvas 2D context.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} width
     * @param {number} height
     * @param {Object|null} snapshot - Output of NeuralNetwork.prototype.getSnapshot()
     * @param {Object} [meta={}]
     */
    render(ctx, width, height, snapshot, meta = {}) {
      if (!ctx || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        return;
      }

      const info = meta && typeof meta === 'object' ? meta : {};
      const theme = this.theme;

      ctx.save();
      ctx.clearRect(0, 0, width, height);
      drawLabCardBackground(ctx, width, height, theme);

      if (!snapshot || typeof snapshot !== 'object') {
        this._renderEmptyState(ctx, width, height, info);
        ctx.restore();
        return;
      }

      const inputs = snapshot.inputs || [];
      const hidden = snapshot.hidden || [];
      const outputs = snapshot.outputs || [];
      const wIH = snapshot.wIH || [];
      const bH = snapshot.bH || [];
      const wHO = snapshot.wHO || [];
      const bO = snapshot.bO || [];

      const inputCount = Number.isInteger(snapshot.inputCount) && snapshot.inputCount > 0
        ? snapshot.inputCount
        : (inputs.length || 5);
      const hiddenCount = Number.isInteger(snapshot.hiddenCount) && snapshot.hiddenCount > 0
        ? snapshot.hiddenCount
        : (hidden.length || 6);
      const outputCount = Number.isInteger(snapshot.outputCount) && snapshot.outputCount > 0
        ? snapshot.outputCount
        : (outputs.length || 1);

      const outputVal = clamp(safeNumber(outputs[0], 0), 0, 1);
      const shouldFlap = typeof snapshot.shouldFlap === 'boolean' ? snapshot.shouldFlap : (outputVal > 0.5);
      const actTag = snapshot.activation === 'relu' ? 'ReLU' : 'tanh';

      // 1. Header strip (top ~26-28px)
      const headerH = clamp(Math.round(height * 0.105), 25, 30);
      this._renderHeader(ctx, width, headerH, {
        inputCount,
        hiddenCount,
        outputCount,
        actTag,
        shouldFlap,
        outputVal,
        info,
      });

      // 2. Dynamic topology geometry
      const footerH = 22;
      const layerTitleY = headerH + 10;
      const topPad = headerH + 22;
      const bottomPad = height - footerH - 12;
      const availH = Math.max(60, bottomPad - topPad);

      const baseR = clamp(Math.min(width, height) * 0.044, 10, 15);
      const maxLayersCount = Math.max(inputCount, hiddenCount);
      const maxRByH = maxLayersCount > 1 ? availH / (maxLayersCount * 2.38) : 15;
      const nodeR = clamp(Math.min(baseR, maxRByH), 8.5, 15);
      const outR = nodeR + 4;

      const xIn = Math.round(Math.max(124, width * 0.34));
      const xHid = Math.round(Math.max(xIn + 64, width * 0.62));
      const xOut = Math.round(Math.min(width - outR - 20, Math.max(xHid + 58, width * 0.85)));

      const hidTop = topPad + nodeR;
      const hidBottom = bottomPad - nodeR;
      const inInset = Math.min(12, Math.max(4, (hidBottom - hidTop) * 0.06));
      const inTop = hidTop + inInset;
      const inBottom = hidBottom - inInset;

      const inNodes = populateColumnCoords(this._inNodes, inputCount, xIn, inTop, inBottom);
      const hidNodes = populateColumnCoords(this._hidNodes, hiddenCount, xHid, hidTop, hidBottom);
      const outNodes = populateColumnCoords(this._outNodes, outputCount, xOut, hidTop, hidBottom);

      // Subtle layer column labels
      ctx.font = `600 9.5px ${SANS_FONT}`;
      ctx.fillStyle = theme.textMuted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`输入层 (${inputCount})`, xIn, layerTitleY);
      ctx.fillText(`隐藏层 (${hiddenCount})`, xHid, layerTitleY);
      ctx.fillText(`输出层 (${outputCount})`, xOut, layerTitleY);

      // 3. Draw synapses (weak edges first, strong active pathways on top)
      this._renderSynapses(ctx, inNodes, hidNodes, inputCount, hiddenCount, wIH, inputs, false);
      this._renderSynapses(ctx, hidNodes, outNodes, hiddenCount, outputCount, wHO, hidden, true);

      // 4. Draw Input Nodes & Left Feature Labels + Live Values
      this._renderInputNodes(ctx, inNodes, inputCount, inputs, nodeR);

      // 5. Draw Hidden Nodes with activation brightness, glow, value & bias dot
      this._renderHiddenNodes(ctx, hidNodes, hiddenCount, hidden, bH, nodeR);

      // 6. Draw Output Node(s) with threshold ring, pulsing halo, readout & FLAP/GLIDE status
      this._renderOutputNodes(ctx, outNodes, outputCount, outputs, bO, outR, shouldFlap, info);

      // 7. Footer legend
      this._renderFooterLegend(ctx, width, height, footerH);

      ctx.restore();
    }

    _renderEmptyState(ctx, width, height, info) {
      const theme = this.theme;
      const cx = width * 0.5;
      const cy = height * 0.5;

      // Subtle header strip
      const headerH = 26;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.fillRect(1, 1, width - 2, headerH);
      ctx.strokeStyle = theme.divider;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(1, headerH + 0.5);
      ctx.lineTo(width - 1, headerH + 0.5);
      ctx.stroke();

      ctx.font = `600 11.5px ${SANS_FONT}`;
      ctx.fillStyle = theme.textSecondary;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(info.birdLabel || '当前领头鸟 #1', 12, headerH * 0.5 + 1);

      // Center standby node graphic
      if (typeof ctx.createRadialGradient === 'function') {
        const g = ctx.createRadialGradient(cx, cy - 10, 2, cx, cy - 10, 36);
        g.addColorStop(0, 'rgba(56, 189, 248, 0.2)');
        g.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy - 10, 36, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 1.4;
      setLineDashSafe(ctx, [4, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy - 10, 16, 0, Math.PI * 2);
      ctx.stroke();
      setLineDashSafe(ctx, []);

      ctx.font = `600 13px ${SANS_FONT}`;
      ctx.fillStyle = '#cbd5e1';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('等待神经信号...', cx, cy + 20);

      ctx.font = `500 10px ${MONO_FONT}`;
      ctx.fillStyle = theme.textMuted;
      ctx.fillText('5 → 6 → 1 · tanh / σ', cx, cy + 38);
    }

    _renderHeader(ctx, width, headerH, params) {
      const theme = this.theme;
      const { inputCount, hiddenCount, outputCount, actTag, shouldFlap, info } = params;

      // Subtle translucent header strip backdrop
      ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
      ctx.fillRect(1, 1, width - 2, headerH - 1);

      ctx.strokeStyle = theme.divider;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(1, headerH + 0.5);
      ctx.lineTo(width - 1, headerH + 0.5);
      ctx.stroke();

      const midY = headerH * 0.5 + 0.5;

      // Left glowing indicator dot
      const dotX = 14;
      ctx.fillStyle = shouldFlap ? '#4ade80' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(dotX, midY, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Specimen label
      const specimenLabel = info.birdLabel || '当前领头鸟 #1';
      ctx.font = `600 11.5px ${SANS_FONT}`;
      ctx.fillStyle = theme.textPrimary;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const labelX = dotX + 8;
      ctx.fillText(specimenLabel, labelX, midY);
      const labelW = measureTextSafe(ctx, specimenLabel, 8.5);

      // Right decision pill (FLAP! / GLIDE)
      const pillText = shouldFlap ? 'FLAP!' : 'GLIDE';
      ctx.font = `700 10px ${MONO_FONT}`;
      const decisionTextW = measureTextSafe(ctx, pillText, 6.5);
      const decisionW = Math.max(48, decisionTextW + 14);
      const pillH = Math.min(18, headerH - 8);
      const pillY = midY - pillH * 0.5;
      const decisionX = width - 10 - decisionW;

      if (shouldFlap) {
        fillStrokePill(
          ctx,
          decisionX,
          pillY,
          decisionW,
          pillH,
          pillH * 0.5,
          'rgba(34, 197, 94, 0.22)',
          'rgba(250, 204, 21, 0.85)',
          1.2
        );
        ctx.fillStyle = '#fde047';
      } else {
        fillStrokePill(
          ctx,
          decisionX,
          pillY,
          decisionW,
          pillH,
          pillH * 0.5,
          'rgba(30, 41, 59, 0.78)',
          'rgba(100, 116, 139, 0.55)',
          1
        );
        ctx.fillStyle = '#94a3b8';
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillText, decisionX + decisionW * 0.5, midY + 0.5);

      // Optional live score pill next to decision pill
      let rightEdge = decisionX - 6;
      const scoreVal = Number.isFinite(info.score)
        ? info.score
        : (Number.isFinite(info.pipesPassed) ? info.pipesPassed : null);
      if (scoreVal !== null) {
        const scoreStr = `得分 ${scoreVal}`;
        ctx.font = `600 10px ${SANS_FONT}`;
        const sw = measureTextSafe(ctx, scoreStr, 7) + 12;
        const sx = rightEdge - sw;
        if (sx > labelX + labelW + 10) {
          fillStrokePill(
            ctx,
            sx,
            pillY,
            sw,
            pillH,
            pillH * 0.5,
            'rgba(251, 191, 36, 0.14)',
            'rgba(251, 191, 36, 0.45)',
            1
          );
          ctx.fillStyle = '#fbbf24';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(scoreStr, sx + sw * 0.5, midY + 0.5);
          rightEdge = sx - 6;
        }
      }

      // Topology & activation pill (5 → 6 → 1 · tanh/σ) if horizontal room allows
      const topoText = `${inputCount} → ${hiddenCount} → ${outputCount} · ${actTag}/σ`;
      ctx.font = `500 9.5px ${MONO_FONT}`;
      const topoW = measureTextSafe(ctx, topoText, 5.8) + 12;
      const topoX = labelX + labelW + 8;
      if (topoX + topoW <= rightEdge) {
        fillStrokePill(
          ctx,
          topoX,
          pillY,
          topoW,
          pillH,
          pillH * 0.5,
          'rgba(56, 189, 248, 0.10)',
          'rgba(56, 189, 248, 0.28)',
          1
        );
        ctx.fillStyle = '#7dd3fc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(topoText, topoX + topoW * 0.5, midY + 0.5);
      }
    }

    _renderSynapses(ctx, fromNodes, toNodes, fromCount, toCount, weights, sourceActs, isOutputLayer) {
      ctx.lineCap = 'round';

      // Two-pass rendering: dim connections first, high-magnitude active connections on top
      for (let pass = 0; pass < 2; pass++) {
        for (let t = 0; t < toCount; t++) {
          const dst = toNodes[t];
          const rowOffset = t * fromCount;
          for (let s = 0; s < fromCount; s++) {
            const w = safeNumber(weights[rowOffset + s], 0);
            const absW = Math.abs(w);
            const weightNorm = Math.min(1, absW / 2.2);
            const isStrong = weightNorm >= 0.42;
            if ((pass === 0 && isStrong) || (pass === 1 && !isStrong)) {
              continue;
            }

            const src = fromNodes[s];
            const actMag = clamp(Math.abs(safeNumber(sourceActs[s], 0)), 0, 1);
            const lineWidth = 0.65 + weightNorm * 3.8;
            const alpha = clamp(0.18 + weightNorm * 0.5 + actMag * 0.28, 0.16, 0.95);
            const isPos = w >= 0;

            // Subtle outer glow on strongly firing output pathways
            if (isOutputLayer && pass === 1 && weightNorm * actMag > 0.3) {
              ctx.strokeStyle = isPos
                ? `rgba(34, 197, 94, ${(alpha * 0.25).toFixed(3)})`
                : `rgba(244, 63, 94, ${(alpha * 0.25).toFixed(3)})`;
              ctx.lineWidth = lineWidth + 3.2;
              ctx.beginPath();
              ctx.moveTo(src.x, src.y);
              ctx.lineTo(dst.x, dst.y);
              ctx.stroke();
            }

            ctx.strokeStyle = isPos
              ? `rgba(34, 197, 94, ${alpha.toFixed(3)})`
              : `rgba(244, 63, 94, ${alpha.toFixed(3)})`;
            ctx.lineWidth = lineWidth;
            ctx.beginPath();
            ctx.moveTo(src.x, src.y);
            ctx.lineTo(dst.x, dst.y);
            ctx.stroke();
          }
        }
      }
    }

    _renderInputNodes(ctx, nodes, count, inputs, nodeR) {
      const theme = this.theme;
      const labels = this.featureLabels;

      for (let i = 0; i < count; i++) {
        const pt = nodes[i];
        const val = safeNumber(inputs[i], 0);
        const mag = clamp(Math.abs(val), 0, 1);
        const isPos = val >= 0;

        const feat = labels[i] || { label: `输入 ${i + 1}`, shortLabel: `I${i + 1}` };
        const valueStr = formatSigned(val, 2);

        // Left feature label (left-aligned cleanly inside left column)
        const leftEdge = 10;
        const valRightX = pt.x - nodeR - 8;

        // Feature name
        ctx.font = `500 ${nodeR >= 12 ? 10.5 : 10}px ${SANS_FONT}`;
        ctx.fillStyle = mag > 0.45 ? '#f8fafc' : '#cbd5e1';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(feat.label, leftEdge, pt.y);

        // Live numeric value right next to input node
        ctx.font = `600 ${nodeR >= 12 ? 10 : 9.5}px ${MONO_FONT}`;
        if (mag < 0.05) {
          ctx.fillStyle = '#94a3b8';
        } else if (isPos) {
          ctx.fillStyle = '#34d399';
        } else {
          ctx.fillStyle = '#fb7185';
        }
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(valueStr, valRightX, pt.y);

        // Tiny connector tick linking value to node
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(valRightX + 2.5, pt.y);
        ctx.lineTo(pt.x - nodeR - 1.5, pt.y);
        ctx.stroke();

        // Activation radial glow halo
        if (mag > 0.12 && typeof ctx.createRadialGradient === 'function') {
          const glowR = nodeR * (1.55 + mag * 0.6);
          const g = ctx.createRadialGradient(pt.x, pt.y, nodeR * 0.4, pt.x, pt.y, glowR);
          const rgb = isPos ? theme.cyanColor : theme.negColor;
          g.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(0.18 + mag * 0.38).toFixed(3)})`);
          g.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, glowR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Node fill driven by activation intensity
        const fillRgb = isPos ? [20, 184, 166] : [225, 68, 96];
        ctx.fillStyle = lerpRGB(theme.slateNode, fillRgb, mag * 0.85);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, nodeR, 0, Math.PI * 2);
        ctx.fill();

        // Crisp outer rim
        ctx.strokeStyle = isPos
          ? lerpRGB([100, 116, 139], [103, 232, 249], 0.25 + mag * 0.75)
          : lerpRGB([100, 116, 139], [253, 164, 175], 0.25 + mag * 0.75);
        ctx.lineWidth = 1.4 + mag * 0.7;
        ctx.stroke();

        // Short feature tag inside input node
        ctx.font = `700 ${Math.max(8, Math.round(nodeR * 0.72))}px ${MONO_FONT}`;
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(feat.shortLabel || String(i + 1), pt.x, pt.y + 0.5);
      }
    }

    _renderHiddenNodes(ctx, nodes, count, hidden, biases, nodeR) {
      const theme = this.theme;

      for (let h = 0; h < count; h++) {
        const pt = nodes[h];
        const act = safeNumber(hidden[h], 0);
        const mag = clamp(Math.abs(act), 0, 1);
        const isPos = act >= 0;
        const bias = safeNumber(biases[h], 0);

        // Activation-driven radial glow
        if (mag > 0.08 && typeof ctx.createRadialGradient === 'function') {
          const glowR = nodeR * (1.6 + mag * 0.85);
          const g = ctx.createRadialGradient(pt.x, pt.y, nodeR * 0.35, pt.x, pt.y, glowR);
          const rgb = isPos ? theme.posColor : theme.negColor;
          g.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(0.15 + mag * 0.52).toFixed(3)})`);
          g.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, glowR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Fill transitions cleanly from dark slate (0) to luminous emerald (+) or bright crimson (-)
        const targetRgb = isPos ? [22, 196, 118] : [239, 68, 86];
        ctx.fillStyle = lerpRGB(theme.slateNode, targetRgb, mag * 0.92);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, nodeR, 0, Math.PI * 2);
        ctx.fill();

        // Outer border brightens with activation
        ctx.strokeStyle = isPos
          ? lerpRGB([94, 112, 138], [134, 239, 172], 0.2 + mag * 0.8)
          : lerpRGB([94, 112, 138], [253, 164, 175], 0.2 + mag * 0.8);
        ctx.lineWidth = 1.4 + mag * 0.8;
        ctx.stroke();

        // Subtle bias indicator dot on top rim of node
        const biasMag = clamp(Math.abs(bias) / 1.5, 0, 1);
        if (biasMag > 0.05) {
          ctx.fillStyle = bias >= 0
            ? `rgba(74, 222, 128, ${(0.35 + biasMag * 0.65).toFixed(3)})`
            : `rgba(251, 113, 133, ${(0.35 + biasMag * 0.65).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y - nodeR, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Compact numeric activation readout inside node
        ctx.font = `700 ${Math.max(8, Math.round(nodeR * 0.66))}px ${MONO_FONT}`;
        ctx.fillStyle = mag > 0.35 ? '#ffffff' : '#cbd5e1';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(formatSigned(act, 1), pt.x, pt.y + 0.5);
      }
    }

    _renderOutputNodes(ctx, nodes, count, outputs, biases, outR, primaryShouldFlap, info) {
      const theme = this.theme;
      const pulsePhase = Number.isFinite(info.frame) ? info.frame * 0.16 : 0;
      const pulseBoost = 0.88 + 0.12 * Math.sin(pulsePhase);

      for (let o = 0; o < count; o++) {
        const pt = nodes[o];
        const val = clamp(safeNumber(outputs[o], 0), 0, 1);
        const flap = o === 0 ? primaryShouldFlap : (val > 0.5);
        const bias = safeNumber(biases[o], 0);
        const ringR = outR + 4.5;

        // Dramatic pulsing gold-green halo when firing (> 0.5)
        if (typeof ctx.createRadialGradient === 'function') {
          const strength = flap ? (0.45 + (val - 0.5) * 1.1) * pulseBoost : (0.14 + val * 0.2);
          const haloR = outR * (flap ? 2.65 : 1.75);
          const g = ctx.createRadialGradient(pt.x, pt.y, outR * 0.3, pt.x, pt.y, haloR);
          if (flap) {
            g.addColorStop(0, `rgba(250, 204, 21, ${(0.55 * strength).toFixed(3)})`);
            g.addColorStop(0.45, `rgba(34, 197, 94, ${(0.38 * strength).toFixed(3)})`);
            g.addColorStop(1, 'rgba(34, 197, 94, 0)');
          } else {
            g.addColorStop(0, `rgba(56, 189, 248, ${(0.32 * strength).toFixed(3)})`);
            g.addColorStop(1, 'rgba(56, 189, 248, 0)');
          }
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, haloR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Outer threshold ring (0.5 reference track)
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, ringR, 0, Math.PI * 2);
        ctx.stroke();

        // Probability progress arc around threshold ring
        const startAngle = -Math.PI * 0.5;
        const endAngle = startAngle + val * Math.PI * 2;
        ctx.strokeStyle = flap ? '#facc15' : '#38bdf8';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, ringR, startAngle, endAngle);
        ctx.stroke();

        // 0.5 threshold tick mark at bottom of outer ring
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y + ringR - 2.5);
        ctx.lineTo(pt.x, pt.y + ringR + 2.5);
        ctx.stroke();

        // Main output circle fill
        if (flap) {
          const intensity = clamp((val - 0.5) * 2, 0, 1);
          ctx.fillStyle = lerpRGB([22, 163, 74], [217, 179, 16], 0.25 + intensity * 0.45);
        } else {
          ctx.fillStyle = lerpRGB(theme.slateNode, [30, 64, 108], val * 1.4);
        }
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, outR, 0, Math.PI * 2);
        ctx.fill();

        // Crisp outer rim
        ctx.strokeStyle = flap ? '#fef08a' : '#64748b';
        ctx.lineWidth = flap ? 2.2 : 1.5;
        ctx.stroke();

        // Subtle output bias indicator dot on top rim
        const biasMag = clamp(Math.abs(bias) / 1.5, 0, 1);
        if (biasMag > 0.05) {
          ctx.fillStyle = bias >= 0 ? '#4ade80' : '#fb7185';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y - outR, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }

        // Bold probability readout inside output node
        ctx.font = `700 ${Math.max(10, Math.round(outR * 0.62))}px ${MONO_FONT}`;
        ctx.fillStyle = flap ? '#ffffff' : '#e2e8f0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(val.toFixed(2), pt.x, pt.y + 0.5);

        // Threshold caption above & clean FLAP/GLIDE label below
        ctx.font = `500 9px ${MONO_FONT}`;
        ctx.fillStyle = theme.textMuted;
        ctx.fillText('θ = 0.50', pt.x, pt.y - ringR - 9);

        const statusLabel = flap ? '拍翼 FLAP!' : '滑翔 GLIDE';
        ctx.font = `700 10.5px ${SANS_FONT}`;
        ctx.fillStyle = flap ? '#fde047' : '#94a3b8';
        ctx.fillText(statusLabel, pt.x, pt.y + ringR + 13);
      }
    }

    _renderFooterLegend(ctx, width, height, footerH) {
      const theme = this.theme;
      const topY = height - footerH;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
      ctx.fillRect(1, topY, width - 2, footerH - 1);

      ctx.strokeStyle = theme.divider;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(1, topY + 0.5);
      ctx.lineTo(width - 1, topY + 0.5);
      ctx.stroke();

      const midY = topY + footerH * 0.5 + 0.5;
      const compact = width < 410;
      const fontSize = compact ? 9 : 10;
      ctx.font = `500 ${fontSize}px ${SANS_FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      const items = [
        { type: 'pos', text: '正权重(+)' },
        { type: 'neg', text: '负权重(-)' },
        { type: 'width', text: '线宽=|W|' },
        { type: 'thresh', text: '输出>0.5拍翼' },
      ];

      const iconW = 14;
      const iconGap = 4;
      const itemGap = compact ? 10 : 16;

      let totalW = 0;
      const widths = [];
      for (let i = 0; i < items.length; i++) {
        const tw = measureTextSafe(ctx, items[i].text, fontSize * 0.72);
        const iw = iconW + iconGap + tw;
        widths.push(iw);
        totalW += iw + (i > 0 ? itemGap : 0);
      }

      let cursorX = Math.max(10, (width - totalW) * 0.5);

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type === 'pos') {
          ctx.strokeStyle = '#22c55e';
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cursorX + 1, midY);
          ctx.lineTo(cursorX + iconW - 1, midY);
          ctx.stroke();
        } else if (item.type === 'neg') {
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cursorX + 1, midY);
          ctx.lineTo(cursorX + iconW - 1, midY);
          ctx.stroke();
        } else if (item.type === 'width') {
          ctx.fillStyle = '#94a3b8';
          ctx.beginPath();
          ctx.moveTo(cursorX + 1, midY - 0.6);
          ctx.lineTo(cursorX + iconW - 1, midY - 2.6);
          ctx.lineTo(cursorX + iconW - 1, midY + 2.6);
          ctx.lineTo(cursorX + 1, midY + 0.6);
          ctx.closePath();
          ctx.fill();
        } else if (item.type === 'thresh') {
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(cursorX + iconW * 0.5, midY, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = '#94a3b8';
        ctx.fillText(item.text, cursorX + iconW + iconGap, midY);
        cursorX += widths[i] + itemGap;
      }
    }
  }

  /**
   * Real-time Dual-Axis Evolution Progress Chart Renderer.
   * Plots per-generation Best Score (pipes, left gold axis) and Average Survival Duration
   * (seconds, right electric-cyan axis), plus all-time record reference line and Gen-1 live preview.
   */
  class ChartRenderer {
    /**
     * @param {Object} [options={}]
     */
    constructor(options = {}) {
      const opts = options && typeof options === 'object' ? options : {};
      this.scoreColor = opts.scoreColor || '#fbbf24';
      this.survivalColor = opts.survivalColor || '#38bdf8';
      this.recordColor = opts.recordColor || '#f97316';

      this.theme = Object.assign({
        bgTop: '#090f1e',
        bgBottom: '#0c1528',
        border: 'rgba(56, 189, 248, 0.22)',
        cornerAccent: 'rgba(56, 189, 248, 0.55)',
        divider: 'rgba(148, 163, 184, 0.14)',
        grid: 'rgba(148, 163, 184, 0.11)',
        axis: 'rgba(148, 163, 184, 0.26)',
        textPrimary: '#f1f5f9',
        textSecondary: '#cbd5e1',
        textMuted: '#64748b',
      }, opts.theme || {});

      this._xs = [];
      this._scoreYs = [];
      this._survYs = [];
    }

    /**
     * Renders the dual-axis evolution chart.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} width
     * @param {number} height
     * @param {Array<Object>} [history=[]]
     * @param {Object|null} [liveCurrent=null]
     */
    render(ctx, width, height, history = [], liveCurrent = null) {
      if (!ctx || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        return;
      }

      const points = Array.isArray(history) ? history : [];
      const live = liveCurrent && typeof liveCurrent === 'object' ? liveCurrent : null;
      const theme = this.theme;

      ctx.save();
      ctx.clearRect(0, 0, width, height);
      drawLabCardBackground(ctx, width, height, theme);

      // Latest completed generation stats for legend (fallback to live during Gen 1)
      const lastEntry = points.length > 0 ? points[points.length - 1] : null;
      const headerScore = lastEntry && Number.isFinite(lastEntry.bestScore)
        ? lastEntry.bestScore
        : (live && Number.isFinite(live.bestScore) ? live.bestScore : 0);
      const headerSurvSec = lastEntry
        ? getSurvivalSeconds(lastEntry)
        : (live ? getSurvivalSeconds(live) : 0);

      // 1. Header & Legend strip
      const headerH = 28;
      this._renderHeader(ctx, width, headerH, headerScore, headerSurvSec);

      // 2. Plot area margins (extra top headroom so axis unit labels never touch top tick)
      const padLeft = 40;
      const padRight = 44;
      const padTop = 46;
      const padBottom = 26;
      const plotX = padLeft;
      const plotY = padTop;
      const plotW = Math.max(40, width - padLeft - padRight);
      const plotH = Math.max(40, height - padTop - padBottom);
      const plotBottom = plotY + plotH;

      // Subtle inner plot surface
      ctx.fillStyle = 'rgba(15, 23, 42, 0.40)';
      ctx.fillRect(plotX, plotY, plotW, plotH);

      // 3. Auto-scale Y bounds across completed history (and live stats when Gen 1)
      let maxScore = 0;
      let maxSurvSec = 0;
      let allTimeRecord = 0;

      for (let i = 0; i < points.length; i++) {
        const p = points[i] || {};
        const sc = Math.max(0, safeNumber(p.bestScore, 0));
        const sv = getSurvivalSeconds(p);
        if (sc > maxScore) maxScore = sc;
        if (sv > maxSurvSec) maxSurvSec = sv;
        const rec = Math.max(sc, safeNumber(p.allTimeBestScore, 0));
        if (rec > allTimeRecord) allTimeRecord = rec;
      }

      if (live && points.length <= 1) {
        const liveScore = Math.max(0, safeNumber(live.bestScore, 0));
        const liveSurv = getSurvivalSeconds(live);
        if (liveScore > maxScore) maxScore = liveScore;
        if (liveSurv > maxSurvSec) maxSurvSec = liveSurv;
        if (liveScore > allTimeRecord) allTimeRecord = liveScore;
      }

      const yMaxScore = Math.max(4, Math.ceil((maxScore * 1.15) / 4) * 4);
      const yMaxSurv = Math.max(2, Math.ceil((maxSurvSec * 1.15) / 2) * 2);

      const mapScoreY = (val) => plotBottom - (clamp(safeNumber(val, 0), 0, yMaxScore) / yMaxScore) * plotH;
      const mapSurvY = (val) => plotBottom - (clamp(safeNumber(val, 0), 0, yMaxSurv) / yMaxSurv) * plotH;

      // 4. Gridlines & Left/Right Y-axes
      this._renderGridAndAxes(ctx, plotX, plotY, plotW, plotH, yMaxScore, yMaxSurv);

      // 5. Render curves by generation history state
      if (points.length === 0) {
        this._renderGenOneEmpty(ctx, plotX, plotY, plotW, plotH, live, yMaxScore, yMaxSurv);
      } else if (points.length === 1) {
        this._renderSingleGeneration(
          ctx,
          plotX,
          plotY,
          plotW,
          plotH,
          points[0],
          live,
          mapScoreY,
          mapSurvY,
          allTimeRecord
        );
      } else {
        this._renderMultiGeneration(
          ctx,
          plotX,
          plotY,
          plotW,
          plotH,
          points,
          live,
          mapScoreY,
          mapSurvY,
          allTimeRecord
        );
      }

      ctx.restore();
    }

    _renderHeader(ctx, width, headerH, scoreVal, survSec) {
      const theme = this.theme;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
      ctx.fillRect(1, 1, width - 2, headerH - 1);

      ctx.strokeStyle = theme.divider;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(1, headerH + 0.5);
      ctx.lineTo(width - 1, headerH + 0.5);
      ctx.stroke();

      const midY = headerH * 0.5 + 0.5;

      // Left title accent bar + label
      ctx.fillStyle = this.survivalColor;
      ctx.fillRect(10, midY - 5.5, 2.8, 11);

      ctx.font = `600 11.5px ${SANS_FONT}`;
      ctx.fillStyle = theme.textPrimary;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('进化趋势曲线', 18, midY);

      // Right legend pills (gold score + cyan survival)
      const compact = width < 360;
      const survLabel = `${compact ? '存活' : '平均存活(秒)'} ${safeNumber(survSec, 0).toFixed(1)}s`;
      const scoreLabel = `${compact ? '最高' : '最高得分(管)'} ${Math.round(safeNumber(scoreVal, 0))}`;

      ctx.font = `600 ${compact ? 9.5 : 10}px ${SANS_FONT}`;
      const pillH = 17;
      const pillY = midY - pillH * 0.5;

      // Cyan survival pill (rightmost)
      const survW = measureTextSafe(ctx, survLabel, 6.8) + 18;
      const survX = width - 10 - survW;
      fillStrokePill(
        ctx,
        survX,
        pillY,
        survW,
        pillH,
        pillH * 0.5,
        'rgba(56, 189, 248, 0.12)',
        'rgba(56, 189, 248, 0.32)',
        1
      );
      ctx.fillStyle = this.survivalColor;
      ctx.beginPath();
      ctx.arc(survX + 7.5, midY, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#bae6fd';
      ctx.textAlign = 'left';
      ctx.fillText(survLabel, survX + 14, midY + 0.5);

      // Gold score pill (left of cyan pill)
      const scoreW = measureTextSafe(ctx, scoreLabel, 6.8) + 18;
      const scoreX = survX - 6 - scoreW;
      if (scoreX > 95) {
        fillStrokePill(
          ctx,
          scoreX,
          pillY,
          scoreW,
          pillH,
          pillH * 0.5,
          'rgba(251, 191, 36, 0.13)',
          'rgba(251, 191, 36, 0.36)',
          1
        );
        ctx.fillStyle = this.scoreColor;
        ctx.beginPath();
        ctx.arc(scoreX + 7.5, midY, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.textAlign = 'left';
        ctx.fillText(scoreLabel, scoreX + 14, midY + 0.5);
      }
    }

    _renderGridAndAxes(ctx, plotX, plotY, plotW, plotH, yMaxScore, yMaxSurv) {
      const theme = this.theme;
      const plotBottom = plotY + plotH;
      const divisions = 4;

      // Axis unit headers positioned cleanly above the top tick label
      ctx.font = `600 9px ${SANS_FONT}`;
      ctx.textBaseline = 'bottom';
      ctx.textAlign = 'right';
      ctx.fillStyle = this.scoreColor;
      ctx.fillText('得分', plotX - 6, plotY - 8);

      ctx.textAlign = 'left';
      ctx.fillStyle = this.survivalColor;
      ctx.fillText('秒', plotX + plotW + 6, plotY - 8);

      // Horizontal gridlines + Left/Right tick values
      ctx.font = `500 9.5px ${MONO_FONT}`;
      ctx.textBaseline = 'middle';

      for (let i = 0; i <= divisions; i++) {
        const frac = i / divisions;
        const y = plotBottom - frac * plotH;

        ctx.strokeStyle = i === 0 ? theme.axis : theme.grid;
        ctx.lineWidth = i === 0 ? 1.1 : 1;
        setLineDashSafe(ctx, i === 0 ? [] : [3, 3]);
        ctx.beginPath();
        ctx.moveTo(plotX, Math.round(y) + 0.5);
        ctx.lineTo(plotX + plotW, Math.round(y) + 0.5);
        ctx.stroke();

        // Left Y-axis tick (Score - amber gold)
        const scVal = frac * yMaxScore;
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
        ctx.fillText(formatCompactTick(scVal), plotX - 6, y);

        // Right Y-axis tick (Survival sec - electric cyan)
        const svVal = frac * yMaxSurv;
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.fillText(`${formatCompactTick(svVal)}s`, plotX + plotW + 6, y);
      }
      setLineDashSafe(ctx, []);

      // Subtle vertical axis rails
      ctx.strokeStyle = theme.axis;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(plotX + 0.5, plotY);
      ctx.lineTo(plotX + 0.5, plotBottom);
      ctx.moveTo(plotX + plotW + 0.5, plotY);
      ctx.lineTo(plotX + plotW + 0.5, plotBottom);
      ctx.stroke();
    }

    _renderGenOneEmpty(ctx, plotX, plotY, plotW, plotH, live, yMaxScore, yMaxSurv) {
      const plotBottom = plotY + plotH;
      const cx = plotX + plotW * 0.5;
      const cy = plotY + plotH * 0.5;

      // X-axis G1 label
      ctx.font = `500 9.5px ${MONO_FONT}`;
      ctx.fillStyle = this.theme.textMuted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('G1', cx, plotBottom + 7);

      // Centered status card
      const cardW = Math.min(plotW - 16, 290);
      const cardH = live ? 64 : 40;
      const cardX = cx - cardW * 0.5;
      const cardY = cy - cardH * 0.5;

      fillStrokePill(
        ctx,
        cardX,
        cardY,
        cardW,
        cardH,
        8,
        'rgba(15, 23, 42, 0.80)',
        'rgba(56, 189, 248, 0.24)',
        1
      );

      ctx.font = `500 11px ${SANS_FONT}`;
      ctx.fillStyle = '#cbd5e1';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        '第 1 代评估中... 首代结束后绘制进化曲线',
        cx,
        live ? cardY + 18 : cy
      );

      if (live) {
        const liveScore = Math.max(0, Math.round(safeNumber(live.bestScore, 0)));
        const liveSurv = getSurvivalSeconds(live);
        const readout = `当前最高 ${liveScore} 管 · 存活 ${liveSurv.toFixed(1)}s`;

        ctx.font = `600 10.5px ${MONO_FONT}`;
        ctx.fillStyle = '#fde68a';
        ctx.fillText(readout, cx, cardY + 37);

        // Live twin progress preview bars
        const barAreaW = cardW - 28;
        const halfBarW = (barAreaW - 8) * 0.5;
        const barY = cardY + 50;
        const barH = 5;

        // Gold score preview bar
        fillStrokePill(ctx, cardX + 14, barY, halfBarW, barH, 2.5, 'rgba(251, 191, 36, 0.14)', null, 0);
        const scoreFillW = Math.max(liveScore > 0 ? 6 : 2, halfBarW * clamp(liveScore / yMaxScore, 0, 1));
        fillStrokePill(ctx, cardX + 14, barY, scoreFillW, barH, 2.5, this.scoreColor, null, 0);

        // Cyan survival preview bar
        const survBarX = cardX + 14 + halfBarW + 8;
        fillStrokePill(ctx, survBarX, barY, halfBarW, barH, 2.5, 'rgba(56, 189, 248, 0.14)', null, 0);
        const survFillW = Math.max(liveSurv > 0 ? 6 : 2, halfBarW * clamp(liveSurv / yMaxSurv, 0, 1));
        fillStrokePill(ctx, survBarX, barY, survFillW, barH, 2.5, this.survivalColor, null, 0);
      }
    }

    _renderSingleGeneration(ctx, plotX, plotY, plotW, plotH, entry, live, mapScoreY, mapSurvY, allTimeRecord) {
      const plotBottom = plotY + plotH;
      const g1Score = Math.max(0, safeNumber(entry.bestScore, 0));
      const g1Surv = getSurvivalSeconds(entry);
      const g1Label = `G${entry.generation || 1}`;

      const yScore1 = mapScoreY(g1Score);
      const ySurv1 = mapSurvY(g1Surv);

      if (allTimeRecord > 0) {
        this._renderRecordLine(ctx, plotX, plotY, plotW, mapScoreY(allTimeRecord), allTimeRecord);
      }

      if (live) {
        const x1 = plotX + plotW * 0.22;
        const xLive = plotX + plotW * 0.84;
        const liveScore = Math.max(0, safeNumber(live.bestScore, 0));
        const liveSurv = getSurvivalSeconds(live);
        const yScoreLive = mapScoreY(liveScore);
        const ySurvLive = mapSurvY(liveSurv);

        // Baseline connector from origin to G1
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(plotX, plotBottom);
        ctx.lineTo(x1, ySurv1);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(plotX, plotBottom);
        ctx.lineTo(x1, yScore1);
        ctx.stroke();

        // Dashed live preview connector from G1 -> Live Gen 2
        setLineDashSafe(ctx, [4, 4]);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x1, ySurv1);
        ctx.lineTo(xLive, ySurvLive);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(x1, yScore1);
        ctx.lineTo(xLive, yScoreLive);
        ctx.stroke();
        setLineDashSafe(ctx, []);

        // G1 solid highlighted markers
        this._drawMarkerDot(ctx, x1, ySurv1, 4, this.survivalColor, false);
        this._drawMarkerDot(ctx, x1, yScore1, 4.5, this.scoreColor, true);

        // Live Gen 2 hollow ring markers
        this._drawHollowMarker(ctx, xLive, ySurvLive, 3.8, this.survivalColor);
        this._drawHollowMarker(ctx, xLive, yScoreLive, 4.2, this.scoreColor);

        // X-axis labels
        ctx.font = `500 9.5px ${MONO_FONT}`;
        ctx.fillStyle = this.theme.textSecondary;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(g1Label, x1, plotBottom + 7);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillText(`G${(entry.generation || 1) + 1}*`, xLive, plotBottom + 7);
      } else {
        const cx = plotX + plotW * 0.5;

        // Subtle baseline & vertical anchor guide
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(plotX, plotBottom);
        ctx.lineTo(cx, ySurv1);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(plotX, plotBottom);
        ctx.lineTo(cx, yScore1);
        ctx.stroke();

        this._drawMarkerDot(ctx, cx, ySurv1, 4, this.survivalColor, false);
        this._drawMarkerDot(ctx, cx, yScore1, 4.8, this.scoreColor, true);

        ctx.font = `500 9.5px ${MONO_FONT}`;
        ctx.fillStyle = this.theme.textSecondary;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(g1Label, cx, plotBottom + 7);
      }
    }

    _renderMultiGeneration(ctx, plotX, plotY, plotW, plotH, points, live, mapScoreY, mapSurvY, allTimeRecord) {
      const plotBottom = plotY + plotH;
      const n = points.length;

      // Plot completed generations cleanly without a distracting cliff-drop to 0 at new-gen frame 0
      const hasLiveTail = false;
      const totalSegments = n - 1;
      const stepX = totalSegments > 0 ? plotW / totalSegments : plotW;

      const xs = this._xs;
      const scoreYs = this._scoreYs;
      const survYs = this._survYs;
      xs.length = n;
      scoreYs.length = n;
      survYs.length = n;

      for (let i = 0; i < n; i++) {
        const p = points[i] || {};
        xs[i] = plotX + i * stepX;
        scoreYs[i] = mapScoreY(Math.max(0, safeNumber(p.bestScore, 0)));
        survYs[i] = mapSurvY(getSurvivalSeconds(p));
      }

      // 1. Average Survival (seconds) — Translucent cyan area + crisp 2px polyline
      const survGrad = ctx.createLinearGradient(0, plotY, 0, plotBottom);
      survGrad.addColorStop(0, 'rgba(56, 189, 248, 0.26)');
      survGrad.addColorStop(1, 'rgba(56, 189, 248, 0.01)');

      ctx.beginPath();
      ctx.moveTo(xs[0], plotBottom);
      for (let i = 0; i < n; i++) {
        ctx.lineTo(xs[i], survYs[i]);
      }
      ctx.lineTo(xs[n - 1], plotBottom);
      ctx.closePath();
      ctx.fillStyle = survGrad;
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        if (i === 0) ctx.moveTo(xs[i], survYs[i]);
        else ctx.lineTo(xs[i], survYs[i]);
      }
      ctx.strokeStyle = this.survivalColor;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      // 2. Best Score (pipes) — Translucent gold area + crisp 2.5px polyline
      const scoreGrad = ctx.createLinearGradient(0, plotY, 0, plotBottom);
      scoreGrad.addColorStop(0, 'rgba(251, 191, 36, 0.28)');
      scoreGrad.addColorStop(1, 'rgba(251, 191, 36, 0.01)');

      ctx.beginPath();
      ctx.moveTo(xs[0], plotBottom);
      for (let i = 0; i < n; i++) {
        ctx.lineTo(xs[i], scoreYs[i]);
      }
      ctx.lineTo(xs[n - 1], plotBottom);
      ctx.closePath();
      ctx.fillStyle = scoreGrad;
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        if (i === 0) ctx.moveTo(xs[i], scoreYs[i]);
        else ctx.lineTo(xs[i], scoreYs[i]);
      }
      ctx.strokeStyle = this.scoreColor;
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      // 3. All-time record horizontal dashed line labeled "纪录 X"
      if (allTimeRecord > 0) {
        this._renderRecordLine(ctx, plotX, plotY, plotW, mapScoreY(allTimeRecord), allTimeRecord);
      }

      // 4. Optional dashed live connector to current in-progress generation
      if (hasLiveTail) {
        const liveX = plotX + plotW;
        const liveScoreY = mapScoreY(Math.max(0, safeNumber(live.bestScore, 0)));
        const liveSurvY = mapSurvY(getSurvivalSeconds(live));

        setLineDashSafe(ctx, [3, 3]);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(xs[n - 1], survYs[n - 1]);
        ctx.lineTo(liveX, liveSurvY);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(251, 191, 36, 0.82)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(xs[n - 1], scoreYs[n - 1]);
        ctx.lineTo(liveX, liveScoreY);
        ctx.stroke();
        setLineDashSafe(ctx, []);

        this._drawHollowMarker(ctx, liveX, liveSurvY, 3, this.survivalColor);
        this._drawHollowMarker(ctx, liveX, liveScoreY, 3.4, this.scoreColor);
      }

      // 5. Data point markers (when points.length <= 35) + glowing latest score marker
      if (n <= 35) {
        for (let i = 0; i < n; i++) {
          ctx.fillStyle = this.survivalColor;
          ctx.beginPath();
          ctx.arc(xs[i], survYs[i], 2.5, 0, Math.PI * 2);
          ctx.fill();

          if (i < n - 1) {
            ctx.fillStyle = this.scoreColor;
            ctx.beginPath();
            ctx.arc(xs[i], scoreYs[i], 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Glowing latest completed score marker dot
      this._drawMarkerDot(ctx, xs[n - 1], scoreYs[n - 1], 4.2, this.scoreColor, true);

      // 6. Smart thinned X-axis generation ticks (max ~6-7 non-overlapping labels)
      const tickSpanW = hasLiveTail ? (xs[n - 1] - plotX) : plotW;
      const tickIndices = computeXTickIndices(n, Math.max(40, tickSpanW), 6);

      ctx.font = `500 9.5px ${MONO_FONT}`;
      ctx.fillStyle = this.theme.textMuted;
      ctx.textBaseline = 'top';

      for (let t = 0; t < tickIndices.length; t++) {
        const idx = tickIndices[t];
        const x = xs[idx];
        const genNum = (points[idx] && Number.isFinite(points[idx].generation))
          ? points[idx].generation
          : (idx + 1);
        const label = `G${genNum}`;

        // Small tick mark on bottom axis
        ctx.strokeStyle = this.theme.axis;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, plotBottom);
        ctx.lineTo(x, plotBottom + 4);
        ctx.stroke();

        // Keep edge labels neatly inside margins
        if (idx === 0) {
          ctx.textAlign = 'left';
        } else if (idx === n - 1 && !hasLiveTail) {
          ctx.textAlign = 'right';
        } else {
          ctx.textAlign = 'center';
        }
        ctx.fillText(label, x, plotBottom + 6);
      }
    }

    _renderRecordLine(ctx, plotX, plotY, plotW, yRecord, recordVal) {
      const y = clamp(yRecord, plotY + 1, plotY + 9999);

      setLineDashSafe(ctx, [5, 4]);
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.78)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(plotX, y);
      ctx.lineTo(plotX + plotW, y);
      ctx.stroke();
      setLineDashSafe(ctx, []);

      // Compact "纪录 X" badge positioned cleanly inside plot area
      const text = `纪录 ${Math.round(recordVal)}`;
      ctx.font = `600 9.5px ${SANS_FONT}`;
      const badgeW = measureTextSafe(ctx, text, 6.8) + 10;
      const badgeH = 15;
      const badgeX = plotX + plotW - badgeW - 4;
      // Place above line unless too close to top of plot, then place below line
      const badgeY = (y - badgeH - 3 >= plotY + 2) ? (y - badgeH - 3) : (y + 3);

      fillStrokePill(
        ctx,
        badgeX,
        badgeY,
        badgeW,
        badgeH,
        4,
        'rgba(249, 115, 22, 0.20)',
        'rgba(249, 115, 22, 0.65)',
        1
      );
      ctx.fillStyle = '#fdba74';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, badgeX + badgeW * 0.5, badgeY + badgeH * 0.5 + 0.5);
    }

    _drawMarkerDot(ctx, x, y, radius, color, glowing) {
      if (glowing && typeof ctx.createRadialGradient === 'function') {
        const g = ctx.createRadialGradient(x, y, radius * 0.3, x, y, radius * 3.1);
        g.addColorStop(0, 'rgba(251, 191, 36, 0.65)');
        g.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, radius * 3.1, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = glowing ? '#fef08a' : color;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = glowing ? color : '#090f1e';
      ctx.lineWidth = glowing ? 1.8 : 1.2;
      ctx.stroke();
    }

    _drawHollowMarker(ctx, x, y, radius, color) {
      ctx.fillStyle = '#090f1e';
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }

  const exportsObj = {
    BrainRenderer,
    ChartRenderer,
  };

  if (isNode) {
    module.exports = exportsObj;
  } else {
    root.NeuroFlappy = root.NeuroFlappy || {};
    Object.assign(root.NeuroFlappy, exportsObj);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
