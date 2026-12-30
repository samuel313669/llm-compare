(function (root) {
  'use strict';

  const NS = root.FlappyNeuroLab || (root.FlappyNeuroLab = {});

  const FONT_SANS = '"Inter", "PingFang SC", "Microsoft YaHei UI", system-ui, sans-serif';
  const FONT_MONO = '"JetBrains Mono", "Cascadia Code", ui-monospace, monospace';

  const DEFAULT_INPUT_LABELS = Object.freeze([
    '小鸟 Y 高度',
    '垂直速度 Vy',
    '管道水平距离',
    '上缺口 Y',
    '下缺口 Y',
  ]);

  const COLORS = Object.freeze({
    bgTop: '#08101f',
    bgBottom: '#050a14',
    bgGlassBorder: 'rgba(148, 163, 184, 0.16)',
    bgTopHighlight: 'rgba(226, 232, 240, 0.08)',
    dotGrid: 'rgba(148, 163, 184, 0.075)',
    gridLine: 'rgba(148, 163, 184, 0.13)',
    axisSpine: 'rgba(148, 163, 184, 0.28)',
    textPrimary: '#e2e8f0',
    textSecondary: '#94a3b8',
    textMuted: '#64748b',
    posCore: '#22c55e',
    posBright: '#4ade80',
    negCore: '#ef4444',
    negBright: '#f87171',
    gold: '#facc15',
    goldSoft: 'rgba(250, 204, 21, 0.28)',
    cyan: '#38bdf8',
    cyanSoft: 'rgba(56, 189, 248, 0.26)',
    emerald: '#34d399',
  });

  function clamp(value, min, max) {
    return value < min ? min : (value > max ? max : value);
  }

  function safeNumber(value, fallback) {
    return Number.isFinite(value) ? value : (fallback !== undefined ? fallback : 0);
  }

  function formatSigned(value, digits) {
    const d = digits !== undefined ? digits : 2;
    const threshold = Math.pow(10, -d) * 0.5;
    const v = Math.abs(value) < threshold ? 0 : value;
    const prefix = v > 0 ? '+' : '';
    return prefix + v.toFixed(d);
  }

  function formatCompactNodeValue(value, radius) {
    const v = Math.abs(value) < 0.005 ? 0 : value;
    if (radius >= 15.5) {
      return (v > 0 ? '+' : '') + v.toFixed(2);
    }
    if (radius >= 11.2) {
      const s = (v > 0 ? '+' : '') + v.toFixed(1);
      return s === '+0.0' || s === '-0.0' ? '0.0' : s;
    }
    const s = v.toFixed(1);
    return s === '-0.0' ? '0.0' : s;
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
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

  function mixRgb(a, b, t) {
    const k = clamp(t, 0, 1);
    const r = Math.round(a[0] + (b[0] - a[0]) * k);
    const g = Math.round(a[1] + (b[1] - a[1]) * k);
    const bl = Math.round(a[2] + (b[2] - a[2]) * k);
    return [r, g, bl];
  }

  function rgba(rgb, alpha) {
    return 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', ' + clamp(alpha, 0, 1).toFixed(3) + ')';
  }

  function drawObsidianBackdrop(ctx, width, height, withDots) {
    ctx.clearRect(0, 0, width, height);

    const bgGrad = ctx.createLinearGradient(0, 0, width * 0.35, height);
    bgGrad.addColorStop(0, '#0a1326');
    bgGrad.addColorStop(0.55, '#070e1d');
    bgGrad.addColorStop(1, '#040912');
    roundedRectPath(ctx, 0, 0, width, height, 10);
    ctx.fillStyle = bgGrad;
    ctx.fill();

    ctx.save();
    roundedRectPath(ctx, 0, 0, width, height, 10);
    ctx.clip();

    // Soft ambient glass sheen from top-left
    const sheen = ctx.createRadialGradient(
      width * 0.16,
      height * 0.08,
      8,
      width * 0.16,
      height * 0.08,
      Math.max(width, height) * 0.72
    );
    sheen.addColorStop(0, 'rgba(56, 189, 248, 0.065)');
    sheen.addColorStop(0.45, 'rgba(15, 23, 42, 0.02)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, width, height);

    if (withDots) {
      const step = 18;
      ctx.fillStyle = COLORS.dotGrid;
      for (let y = 11; y < height - 6; y += step) {
        for (let x = 11; x < width - 6; x += step) {
          ctx.fillRect(x, y, 1.35, 1.35);
        }
      }
    }

    // Ultra-subtle top highlight hairline
    const topLine = ctx.createLinearGradient(16, 0, width - 16, 0);
    topLine.addColorStop(0, 'rgba(226, 232, 240, 0)');
    topLine.addColorStop(0.5, COLORS.bgTopHighlight);
    topLine.addColorStop(1, 'rgba(226, 232, 240, 0)');
    ctx.strokeStyle = topLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(12, 1);
    ctx.lineTo(width - 12, 1);
    ctx.stroke();

    ctx.restore();

    // Outer glass rim
    roundedRectPath(ctx, 0.5, 0.5, width - 1, height - 1, 10);
    ctx.strokeStyle = COLORS.bgGlassBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Color palette for signed activations in [-1, 1] (keeps text high-contrast)
  const SLATE_FILL = [18, 28, 46];
  const POS_FILL = [10, 118, 92];
  const NEG_FILL = [152, 28, 56];
  const SLATE_RIM = [90, 110, 138];
  const POS_RIM = [74, 222, 128];
  const NEG_RIM = [251, 113, 133];

  function getActivationColors(value) {
    const v = clamp(safeNumber(value, 0), -1, 1);
    const mag = Math.abs(v);
    const eased = Math.pow(mag, 0.78);
    if (v >= 0) {
      return {
        fill: mixRgb(SLATE_FILL, POS_FILL, eased),
        rim: mixRgb(SLATE_RIM, POS_RIM, clamp(0.18 + eased * 0.82, 0, 1)),
        glow: [52, 211, 153],
        mag,
        positive: true,
      };
    }
    return {
      fill: mixRgb(SLATE_FILL, NEG_FILL, eased),
      rim: mixRgb(SLATE_RIM, NEG_RIM, clamp(0.18 + eased * 0.82, 0, 1)),
      glow: [248, 113, 113],
      mag,
      positive: false,
    };
  }

  function getInputLabels() {
    if (NS.NEURAL_CONSTANTS && Array.isArray(NS.NEURAL_CONSTANTS.INPUT_LABELS) && NS.NEURAL_CONSTANTS.INPUT_LABELS.length === 5) {
      return NS.NEURAL_CONSTANTS.INPUT_LABELS;
    }
    return DEFAULT_INPUT_LABELS;
  }

  function computeNetworkLayout(width, height) {
    const w = Math.max(280, width);
    const h = Math.max(170, height);
    const compactH = h < 245;

    const topPad = compactH ? 24 : 34;
    const bottomPad = compactH ? 15 : 24;
    const usableSpan = Math.max(110, h - topPad - bottomPad);

    // Hidden nodes define vertical rhythm (6 evenly spaced nodes)
    const hiddenR = clamp(usableSpan / 13.4, 10.2, 16.5);
    const inputR = clamp(hiddenR * 1.06, 10.8, 17.5);
    const outR = clamp(Math.min(h * 0.096, w * 0.052), 19, 28);

    const hiddenTop = topPad + hiddenR + 3;
    const hiddenBottom = h - bottomPad - hiddenR - 3;
    const hiddenSpan = Math.max(60, hiddenBottom - hiddenTop);

    const inputTop = topPad + inputR + (compactH ? 6 : 10);
    const inputBottom = h - bottomPad - inputR - (compactH ? 6 : 10);
    const inputSpan = Math.max(60, inputBottom - inputTop);

    // Horizontal layout reserved carefully so Chinese feature names + numeric values never clip
    const valuePillW = w < 480 ? 36 : 42;
    const labelRight = clamp(Math.round(w * 0.258), 118, 146);
    const xIn = labelRight + 10 + inputR;

    const rightPad = 14;
    const gaugeLabelW = 33;
    const gaugeW = clamp(Math.round(w * 0.022), 10, 14);
    const gaugeGap = clamp(Math.round(w * 0.026), 12, 18);
    const gaugeX = w - rightPad - gaugeLabelW - gaugeW;
    const xOut = gaugeX - gaugeGap - outR;

    const xHid = Math.round((xIn + xOut) * 0.5);
    const yOut = Math.round((topPad + (h - bottomPad)) * 0.5) - 2;

    const gaugeTop = clamp(topPad + 14, topPad + 8, yOut - 56);
    const gaugeBottom = clamp(h - bottomPad - 12, yOut + 56, h - bottomPad - 6);

    const inputNodes = [];
    for (let i = 0; i < 5; i++) {
      inputNodes.push({
        x: xIn,
        y: inputTop + (inputSpan * i) / 4,
        r: inputR,
      });
    }

    const hiddenNodes = [];
    for (let i = 0; i < 6; i++) {
      hiddenNodes.push({
        x: xHid,
        y: hiddenTop + (hiddenSpan * i) / 5,
        r: hiddenR,
      });
    }

    return {
      w,
      h,
      compactH,
      topPad,
      bottomPad,
      labelRight,
      valuePillW,
      xIn,
      xHid,
      xOut,
      yOut,
      inputR,
      hiddenR,
      outR,
      inputNodes,
      hiddenNodes,
      gaugeX,
      gaugeW,
      gaugeTop,
      gaugeBottom,
      gaugeHeight: Math.max(60, gaugeBottom - gaugeTop),
    };
  }

  function drawConnection(ctx, x1, y1, x2, y2, weight, srcAct, weightBound) {
    const normW = clamp(Math.abs(weight) / weightBound, 0, 1);
    const lineWidth = 0.7 + normW * 3.9;
    const signal = clamp(Math.abs(srcAct) * normW, 0, 1);
    const baseAlpha = clamp(0.14 + normW * 0.34 + signal * 0.44, 0.14, 0.95);
    const isPos = weight >= 0;

    const dx = x2 - x1;
    const cpOffset = dx * 0.44;
    const cx1 = x1 + cpOffset;
    const cx2 = x2 - cpOffset;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.bezierCurveTo(cx1, y1, cx2, y2, x2, y2);

    // Subtle soft glow pass for strong active pathways
    if (signal > 0.25) {
      ctx.strokeStyle = isPos
        ? 'rgba(74, 222, 128, ' + (signal * 0.28).toFixed(3) + ')'
        : 'rgba(248, 113, 113, ' + (signal * 0.26).toFixed(3) + ')';
      ctx.lineWidth = lineWidth + 3.2;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Core weight edge
    ctx.strokeStyle = isPos
      ? (signal > 0.4 ? 'rgba(74, 222, 128, ' + baseAlpha.toFixed(3) + ')' : 'rgba(34, 197, 94, ' + baseAlpha.toFixed(3) + ')')
      : (signal > 0.4 ? 'rgba(248, 113, 113, ' + baseAlpha.toFixed(3) + ')' : 'rgba(239, 68, 68, ' + baseAlpha.toFixed(3) + ')');
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Bright thin core filament on very active links
    if (signal > 0.5 && lineWidth >= 1.6) {
      ctx.strokeStyle = isPos
        ? 'rgba(187, 247, 208, ' + clamp((signal - 0.35) * 0.72, 0, 0.52).toFixed(3) + ')'
        : 'rgba(254, 202, 202, ' + clamp((signal - 0.35) * 0.72, 0, 0.52).toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.75, lineWidth * 0.28);
      ctx.stroke();
    }
  }

  function drawNeuronCircle(ctx, x, y, r, value, showLabel) {
    const pal = getActivationColors(value);

    // Outer ambient glow proportional to activation magnitude
    if (pal.mag > 0.22) {
      const haloR = r + 5 + pal.mag * 9;
      const halo = ctx.createRadialGradient(x, y, r * 0.5, x, y, haloR);
      halo.addColorStop(0, rgba(pal.glow, 0.28 * pal.mag));
      halo.addColorStop(1, rgba(pal.glow, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main circular fill with slight top-left specular shading
    const fillGrad = ctx.createRadialGradient(
      x - r * 0.3,
      y - r * 0.35,
      r * 0.1,
      x,
      y,
      r
    );
    const brightFill = mixRgb(pal.fill, [255, 255, 255], 0.12 + pal.mag * 0.08);
    fillGrad.addColorStop(0, rgba(brightFill, 0.98));
    fillGrad.addColorStop(1, rgba(pal.fill, 0.96));

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fillGrad;
    ctx.fill();

    // Rim stroke
    ctx.lineWidth = 1.45 + pal.mag * 0.7;
    ctx.strokeStyle = rgba(pal.rim, 0.88);
    ctx.stroke();

    if (showLabel) {
      const fontSize = r >= 15.5 ? 8.6 : (r >= 12 ? 7.6 : 6.6);
      ctx.font = '600 ' + fontSize + 'px ' + FONT_MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pal.mag > 0.25 ? '#f8fafc' : '#cbd5e1';
      ctx.fillText(formatCompactNodeValue(value, r), x, y + 0.4, r * 1.62);
    }
  }

  function drawLayerHeaders(ctx, layout) {
    const y = layout.compactH ? 13 : 16;
    const fontSize = layout.w < 480 ? 9.5 : 10.5;
    ctx.font = '600 ' + fontSize + 'px ' + FONT_SANS;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = 'rgba(148, 163, 184, 0.88)';
    ctx.fillText('输入层 (5)', layout.xIn, y);
    ctx.fillText('隐藏层 tanh (6)', layout.xHid, y);
    ctx.fillText('输出 sigmoid (1)', layout.xOut, y);

    // Subtle tiny accent underlines
    const markers = [
      { x: layout.xIn, w: 32, c: 'rgba(56, 189, 248, 0.35)' },
      { x: layout.xHid, w: 46, c: 'rgba(167, 139, 250, 0.35)' },
      { x: layout.xOut, w: 48, c: 'rgba(250, 204, 21, 0.38)' },
    ];
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      ctx.fillStyle = m.c;
      roundedRectPath(ctx, m.x - m.w * 0.5, y + 8.5, m.w, 1.5, 1);
      ctx.fill();
    }
  }

  function drawNetworkLegend(ctx, layout) {
    const y = layout.h - (layout.compactH ? 8.5 : 11);
    ctx.save();
    ctx.font = '500 9.5px ' + FONT_SANS;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    let x = 14;
    // Positive line sample
    ctx.strokeStyle = COLORS.posBright;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 12, y);
    ctx.stroke();
    ctx.fillStyle = COLORS.textMuted;
    ctx.fillText('正权重', x + 16, y + 0.3);
    x += 54;

    // Negative line sample
    ctx.strokeStyle = COLORS.negBright;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 12, y);
    ctx.stroke();
    ctx.fillStyle = COLORS.textMuted;
    ctx.fillText('负权重', x + 16, y + 0.3);
    x += 54;

    // Thickness hint
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 8, y);
    ctx.stroke();
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(x + 10, y);
    ctx.lineTo(x + 18, y);
    ctx.stroke();
    ctx.fillStyle = COLORS.textMuted;
    ctx.fillText('线宽 = |权重|', x + 23, y + 0.3);

    ctx.restore();
  }

  function drawOutputGauge(ctx, layout, output, flap) {
    const gx = layout.gaugeX;
    const gw = layout.gaugeW;
    const gy = layout.gaugeTop;
    const gh = layout.gaugeHeight;
    const val = clamp(safeNumber(output, 0.5), 0, 1);

    // Track
    roundedRectPath(ctx, gx, gy, gw, gh, gw * 0.45);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Fill from bottom to probability height
    const fillH = val <= 0.001 ? 0 : Math.max(1.5, gh * val);
    const fillY = gy + gh - fillH;

    if (fillH > 0) {
      ctx.save();
      roundedRectPath(ctx, gx + 1, gy + 1, gw - 2, gh - 2, (gw - 2) * 0.45);
      ctx.clip();

      const grad = ctx.createLinearGradient(0, gy + gh, 0, gy);
      grad.addColorStop(0, '#334155');
      grad.addColorStop(0.45, '#38bdf8');
      grad.addColorStop(0.55, '#22c55e');
      grad.addColorStop(1, '#facc15');
      ctx.fillStyle = grad;
      ctx.fillRect(gx, fillY, gw, fillH + 2);

      // Subtle glossy strip along left edge
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(gx + 1.5, fillY, Math.max(1.5, gw * 0.22), fillH);
      ctx.restore();
    }

    // Live level indicator line
    ctx.strokeStyle = flap ? '#fef08a' : '#e0f2fe';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gx - 2, fillY);
    ctx.lineTo(gx + gw + 2, fillY);
    ctx.stroke();

    // Bright dashed 0.50 threshold marker
    const threshY = Math.round(gy + gh * 0.5) + 0.5;
    ctx.save();
    ctx.setLineDash([2.5, 2]);
    ctx.strokeStyle = flap ? 'rgba(250, 204, 21, 0.95)' : 'rgba(248, 250, 252, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(gx - 3, threshY);
    ctx.lineTo(gx + gw + 3, threshY);
    ctx.stroke();
    ctx.restore();

    // Right-side numeric gauge ticks
    ctx.font = '600 8.5px ' + FONT_MONO;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const tx = gx + gw + 8.5;

    ctx.fillStyle = COLORS.textMuted;
    ctx.fillText('1.0', tx, gy + 3);
    ctx.fillText('0.0', tx, gy + gh - 2);

    ctx.font = '700 8.8px ' + FONT_MONO;
    ctx.fillStyle = flap ? COLORS.gold : COLORS.textPrimary;
    ctx.fillText('0.50', tx, threshY);
  }

  /**
   * 1. Champion Brain Live Topology (5 -> 6 -> 1)
   */
  NS.renderNetwork = function renderNetwork(ctx, width, height, state) {
    if (!ctx || width <= 0 || height <= 0) return;

    ctx.save();
    drawObsidianBackdrop(ctx, width, height, true);

    const layout = computeNetworkLayout(width, height);
    const topo = state && state.topology ? state.topology : null;
    const labels = getInputLabels();

    drawLayerHeaders(ctx, layout);

    if (!topo) {
      // Faint ghost skeleton so panel feels alive and avoids layout jump
      ctx.save();
      ctx.globalAlpha = 0.22;
      for (let h = 0; h < 6; h++) {
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.moveTo(layout.inputNodes[i].x + layout.inputR, layout.inputNodes[i].y);
          ctx.lineTo(layout.hiddenNodes[h].x - layout.hiddenR, layout.hiddenNodes[h].y);
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(layout.hiddenNodes[h].x + layout.hiddenR, layout.hiddenNodes[h].y);
        ctx.lineTo(layout.xOut - layout.outR, layout.yOut);
        ctx.stroke();
      }
      for (let i = 0; i < 5; i++) {
        drawNeuronCircle(ctx, layout.inputNodes[i].x, layout.inputNodes[i].y, layout.inputR, 0, false);
      }
      for (let h = 0; h < 6; h++) {
        drawNeuronCircle(ctx, layout.hiddenNodes[h].x, layout.hiddenNodes[h].y, layout.hiddenR, 0, false);
      }
      ctx.beginPath();
      ctx.arc(layout.xOut, layout.yOut, layout.outR, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();

      // Subtle waiting glass pill
      const msg = '等待领头鸟神经网络数据...';
      ctx.font = '500 12px ' + FONT_SANS;
      const tw = ctx.measureText(msg).width;
      const pw = tw + 30;
      const ph = 30;
      const px = (width - pw) * 0.5;
      const py = (height - ph) * 0.5;
      roundedRectPath(ctx, px, py, pw, ph, 15);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = COLORS.textSecondary;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(msg, width * 0.5, height * 0.5 + 0.5);

      ctx.restore();
      return;
    }

    const inputs = topo.inputs || [0, 0, 0, 0, 0];
    const hidden = topo.hidden || [0, 0, 0, 0, 0, 0];
    const output = clamp(safeNumber(topo.output, 0.5), 0, 1);
    const flap = typeof topo.flap === 'boolean' ? topo.flap : output > 0.5;
    const wIH = topo.wIH || [];
    const wHO = topo.wHO || [];
    const weightBound = topo.weightBound > 0 ? topo.weightBound : 5.0;

    // Ambient aura behind output node reflecting live jump vs glide state
    const outAura = ctx.createRadialGradient(
      layout.xOut,
      layout.yOut,
      layout.outR * 0.5,
      layout.xOut,
      layout.yOut,
      layout.outR * 2.8
    );
    if (flap) {
      outAura.addColorStop(0, 'rgba(250, 204, 21, 0.22)');
      outAura.addColorStop(0.55, 'rgba(34, 197, 94, 0.09)');
      outAura.addColorStop(1, 'rgba(34, 197, 94, 0)');
    } else {
      outAura.addColorStop(0, 'rgba(56, 189, 248, 0.12)');
      outAura.addColorStop(1, 'rgba(56, 189, 248, 0)');
    }
    ctx.fillStyle = outAura;
    ctx.beginPath();
    ctx.arc(layout.xOut, layout.yOut, layout.outR * 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Sort edges by |weight| ascending so bold champion pathways draw cleanly on top
    const ihEdges = [];
    for (let h = 0; h < 6; h++) {
      for (let i = 0; i < 5; i++) {
        const w = safeNumber(wIH[h * 5 + i], 0);
        ihEdges.push({
          x1: layout.inputNodes[i].x + layout.inputR * 0.92,
          y1: layout.inputNodes[i].y,
          x2: layout.hiddenNodes[h].x - layout.hiddenR * 0.92,
          y2: layout.hiddenNodes[h].y,
          w,
          src: safeNumber(inputs[i], 0),
          absW: Math.abs(w),
        });
      }
    }
    ihEdges.sort(function (a, b) { return a.absW - b.absW; });
    for (let e = 0; e < ihEdges.length; e++) {
      const edge = ihEdges[e];
      drawConnection(ctx, edge.x1, edge.y1, edge.x2, edge.y2, edge.w, edge.src, weightBound);
    }

    const hoEdges = [];
    for (let h = 0; h < 6; h++) {
      const w = safeNumber(wHO[h], 0);
      hoEdges.push({
        x1: layout.hiddenNodes[h].x + layout.hiddenR * 0.92,
        y1: layout.hiddenNodes[h].y,
        x2: layout.xOut - layout.outR * 0.94,
        y2: layout.yOut,
        w,
        src: safeNumber(hidden[h], 0),
        absW: Math.abs(w),
      });
    }
    hoEdges.sort(function (a, b) { return a.absW - b.absW; });
    for (let e = 0; e < hoEdges.length; e++) {
      const edge = hoEdges[e];
      drawConnection(ctx, edge.x1, edge.y1, edge.x2, edge.y2, edge.w, edge.src, weightBound);
    }

    // Input feature labels + live signed value pills (strictly bounded within left margin)
    const labelFontSize = width < 490 ? 10 : (width < 570 ? 10.8 : 11.5);
    const valFontSize = width < 490 ? 9 : 9.8;
    const pillW = layout.valuePillW;
    const pillH = Math.min(18, layout.inputR * 1.38);
    const pillX = layout.labelRight - pillW;
    const labelMaxW = Math.max(46, pillX - 16);

    for (let i = 0; i < 5; i++) {
      const node = layout.inputNodes[i];
      const val = safeNumber(inputs[i], 0);
      const pal = getActivationColors(val);

      // Feature name (Chinese)
      ctx.font = '500 ' + labelFontSize + 'px ' + FONT_SANS;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pal.mag > 0.45 ? COLORS.textPrimary : 'rgba(203, 213, 225, 0.86)';
      ctx.fillText(labels[i] || ('输入 ' + (i + 1)), pillX - 6, node.y + 0.3, labelMaxW);

      // Numeric readout pill
      roundedRectPath(ctx, pillX, node.y - pillH * 0.5, pillW, pillH, 4.5);
      ctx.fillStyle = rgba(mixRgb([12, 20, 35], pal.fill, 0.55), 0.9);
      ctx.fill();
      ctx.strokeStyle = rgba(pal.rim, 0.42);
      ctx.lineWidth = 0.85;
      ctx.stroke();

      ctx.font = '600 ' + valFontSize + 'px ' + FONT_MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = val >= 0.005 ? '#86efac' : (val <= -0.005 ? '#fda4af' : '#94a3b8');
      ctx.fillText(formatSigned(val, 2), pillX + pillW * 0.5, node.y + 0.5);

      // Input node circle
      drawNeuronCircle(ctx, node.x, node.y, node.r, val, true);
    }

    // Hidden layer nodes (H1..H6) with sleek tucked rim badge
    for (let h = 0; h < 6; h++) {
      const node = layout.hiddenNodes[h];
      const val = safeNumber(hidden[h], 0);
      drawNeuronCircle(ctx, node.x, node.y, node.r, val, true);

      // Small H1..H6 tag chip positioned cleanly to the left of the node rim
      const tw = 16;
      const th = 10.5;
      const tagX = node.x - node.r - tw * 0.5 - 5;
      const tagY = node.y;
      roundedRectPath(ctx, tagX - tw * 0.5, tagY - th * 0.5, tw, th, 3);
      ctx.fillStyle = 'rgba(9, 15, 29, 0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
      ctx.lineWidth = 0.7;
      ctx.stroke();

      ctx.font = '700 6.8px ' + FONT_MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('H' + (h + 1), tagX, tagY + 0.4);
    }

    // Prominent Output Node
    const ox = layout.xOut;
    const oy = layout.yOut;
    const or = layout.outR;

    // Outer status pulse ring
    ctx.beginPath();
    ctx.arc(ox, oy, or + (flap ? 5.5 : 3.5), 0, Math.PI * 2);
    ctx.strokeStyle = flap ? 'rgba(250, 204, 21, 0.52)' : 'rgba(100, 116, 139, 0.25)';
    ctx.lineWidth = flap ? 2 : 1;
    ctx.stroke();

    const outGrad = ctx.createRadialGradient(ox - or * 0.28, oy - or * 0.32, or * 0.12, ox, oy, or);
    if (flap) {
      outGrad.addColorStop(0, '#fef08a');
      outGrad.addColorStop(0.55, '#4ade80');
      outGrad.addColorStop(1, '#16a34a');
    } else {
      outGrad.addColorStop(0, '#475569');
      outGrad.addColorStop(0.65, '#1e293b');
      outGrad.addColorStop(1, '#0f172a');
    }
    ctx.beginPath();
    ctx.arc(ox, oy, or, 0, Math.PI * 2);
    ctx.fillStyle = outGrad;
    ctx.fill();
    ctx.strokeStyle = flap ? COLORS.gold : 'rgba(96, 165, 250, 0.52)';
    ctx.lineWidth = flap ? 2.4 : 1.7;
    ctx.stroke();

    // Numeric sigmoid readout inside output node
    ctx.font = '700 ' + (or >= 24 ? 13 : 11.4) + 'px ' + FONT_MONO;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = flap ? '#052e16' : '#e2e8f0';
    ctx.fillText(output.toFixed(2), ox, oy + 0.5);

    // Output action pill badge below node
    const badgeW = 60;
    const badgeH = 18;
    const badgeY = oy + or + 11;
    roundedRectPath(ctx, ox - badgeW * 0.5, badgeY, badgeW, badgeH, 9);
    if (flap) {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.18)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#fde047';
    } else {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.82)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
    }
    ctx.font = '700 9.6px ' + FONT_SANS;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(flap ? '跳跃 ↑' : '滑翔 —', ox, badgeY + badgeH * 0.5 + 0.4);

    // Subtle threshold caption above output node
    ctx.font = '500 9px ' + FONT_SANS;
    ctx.fillStyle = flap ? 'rgba(253, 224, 71, 0.88)' : COLORS.textMuted;
    ctx.textAlign = 'center';
    ctx.fillText('跳跃 > 0.5', ox, oy - or - 11);

    // Vertical probability gauge bar with dashed 0.50 marker
    drawOutputGauge(ctx, layout, output, flap);

    // Bottom tiny legend
    drawNetworkLegend(ctx, layout);

    ctx.restore();
  };

  // =========================================================================
  // 2. Dual-Axis Evolution Curve + Shared Hit-Test Geometry
  // =========================================================================

  function _getChartBox(width, height) {
    const w = Math.max(120, width);
    const h = Math.max(100, height);
    const left = clamp(Math.round(w * 0.095), 42, 54);
    const right = clamp(Math.round(w * 0.112), 48, 60);
    const top = clamp(Math.round(h * 0.16), 30, 38);
    const bottom = clamp(Math.round(h * 0.145), 25, 32);

    const plotLeft = left;
    const plotRight = w - right;
    const plotTop = top;
    const plotBottom = h - bottom;

    return {
      left: plotLeft,
      right: plotRight,
      top: plotTop,
      bottom: plotBottom,
      width: Math.max(10, plotRight - plotLeft),
      height: Math.max(10, plotBottom - plotTop),
    };
  }

  function _niceIntegerScale(rawMax, minTop) {
    const safeMax = Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 0;
    if (safeMax <= minTop) {
      const step = minTop === 5 ? 1 : (minTop === 120 ? 30 : Math.max(1, Math.ceil(minTop / 4)));
      const ticks = [];
      for (let v = 0; v <= minTop; v += step) {
        ticks.push(v);
      }
      if (ticks[ticks.length - 1] !== minTop) {
        ticks.push(minTop);
      }
      return { max: minTop, step: step, ticks: ticks };
    }

    const target = safeMax * 1.08;
    const multipliers = [1, 2, 2.5, 3, 5];
    let pow = 1;
    while (pow < 1e9) {
      for (let i = 0; i < multipliers.length; i++) {
        const rawStep = multipliers[i] * pow;
        if (rawStep < 1 || Math.abs(rawStep - Math.round(rawStep)) > 1e-6) continue;
        const step = Math.round(rawStep);
        const intervals = Math.ceil(target / step);
        if (intervals >= 3 && intervals <= 5) {
          const max = intervals * step;
          const ticks = [];
          for (let v = 0; v <= max; v += step) {
            ticks.push(v);
          }
          return { max: max, step: step, ticks: ticks };
        }
      }
      pow *= 10;
    }

    const fallbackMax = Math.ceil(target);
    return { max: fallbackMax, step: fallbackMax, ticks: [0, fallbackMax] };
  }

  function _computeChartScales(history) {
    let rawMaxScore = 0;
    let rawMaxFrames = 0;
    if (Array.isArray(history)) {
      for (let i = 0; i < history.length; i++) {
        const item = history[i];
        if (!item) continue;
        const s = safeNumber(item.maxScore, 0);
        const f = safeNumber(item.avgFrames, 0);
        if (s > rawMaxScore) rawMaxScore = s;
        if (f > rawMaxFrames) rawMaxFrames = f;
      }
    }
    return {
      scoreScale: _niceIntegerScale(rawMaxScore, 5),
      frameScale: _niceIntegerScale(rawMaxFrames, 120),
    };
  }

  function _pointCoords(index, history, box, scales) {
    const len = history.length;
    const entry = history[index] || {};
    const x = len <= 1
      ? box.left + box.width * 0.5
      : box.left + (index / (len - 1)) * box.width;
    const scoreVal = Math.max(0, safeNumber(entry.maxScore, 0));
    const frameVal = Math.max(0, safeNumber(entry.avgFrames, 0));
    const yScore = box.bottom - clamp(scoreVal / scales.scoreScale.max, 0, 1) * box.height;
    const yFrames = box.bottom - clamp(frameVal / scales.frameScale.max, 0, 1) * box.height;
    return { x: x, yScore: yScore, yFrames: yFrames, scoreVal: scoreVal, frameVal: frameVal };
  }

  // Monotone cubic Hermite spline (Fritsch-Carlson) — smooth curves with zero overshoot
  function _traceMonotonePath(ctx, pts) {
    const n = pts.length;
    if (n === 0) return;
    ctx.moveTo(pts[0].x, pts[0].y);
    if (n === 1) return;
    if (n === 2) {
      ctx.lineTo(pts[1].x, pts[1].y);
      return;
    }

    const dx = new Array(n - 1);
    const dy = new Array(n - 1);
    const m = new Array(n - 1);
    for (let i = 0; i < n - 1; i++) {
      dx[i] = Math.max(1e-6, pts[i + 1].x - pts[i].x);
      dy[i] = pts[i + 1].y - pts[i].y;
      m[i] = dy[i] / dx[i];
    }

    const tangents = new Array(n);
    tangents[0] = m[0];
    tangents[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (m[i - 1] * m[i] <= 0) {
        tangents[i] = 0;
      } else {
        tangents[i] = (m[i - 1] + m[i]) * 0.5;
      }
    }

    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(m[i]) < 1e-9) {
        tangents[i] = 0;
        tangents[i + 1] = 0;
      } else {
        const a = tangents[i] / m[i];
        const b = tangents[i + 1] / m[i];
        const h = Math.hypot(a, b);
        if (h > 3) {
          const t = 3 / h;
          tangents[i] = t * a * m[i];
          tangents[i + 1] = t * b * m[i];
        }
      }
    }

    for (let i = 0; i < n - 1; i++) {
      const seg = dx[i] / 3;
      ctx.bezierCurveTo(
        pts[i].x + seg,
        pts[i].y + tangents[i] * seg,
        pts[i + 1].x - seg,
        pts[i + 1].y - tangents[i + 1] * seg,
        pts[i + 1].x,
        pts[i + 1].y
      );
    }
  }

  function _drawChartAxesAndGrid(ctx, width, box, scales, history) {
    // Horizontal dashed gridlines aligned with left score axis ticks
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    for (let i = 0; i < scales.scoreScale.ticks.length; i++) {
      const tick = scales.scoreScale.ticks[i];
      const y = Math.round(box.bottom - (tick / scales.scoreScale.max) * box.height) + 0.5;
      if (tick === 0) continue;
      ctx.strokeStyle = COLORS.gridLine;
      ctx.beginPath();
      ctx.moveTo(box.left, y);
      ctx.lineTo(box.right, y);
      ctx.stroke();
    }
    ctx.restore();

    // Crisp left, right, and bottom axis spines
    ctx.strokeStyle = COLORS.axisSpine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(box.left + 0.5, box.top);
    ctx.lineTo(box.left + 0.5, box.bottom + 0.5);
    ctx.lineTo(box.right - 0.5, box.bottom + 0.5);
    ctx.lineTo(box.right - 0.5, box.top);
    ctx.stroke();

    // Left Y-axis ticks (Gold - maxScore)
    ctx.font = '600 9.5px ' + FONT_MONO;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < scales.scoreScale.ticks.length; i++) {
      const tick = scales.scoreScale.ticks[i];
      const y = box.bottom - (tick / scales.scoreScale.max) * box.height;
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
      ctx.beginPath();
      ctx.moveTo(box.left - 3.5, y);
      ctx.lineTo(box.left + 0.5, y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.9)';
      ctx.fillText(String(tick), box.left - 7, y + 0.4);
    }

    // Right Y-axis ticks (Cyan - avgFrames)
    ctx.font = '600 9.5px ' + FONT_MONO;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < scales.frameScale.ticks.length; i++) {
      const tick = scales.frameScale.ticks[i];
      const y = box.bottom - (tick / scales.frameScale.max) * box.height;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
      ctx.beginPath();
      ctx.moveTo(box.right - 0.5, y);
      ctx.lineTo(box.right + 3.5, y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.9)';
      ctx.fillText(String(tick), box.right + 7, y + 0.4);
    }

    // Top header legend & dual-axis titles
    const hy = Math.max(12, box.top - 16);

    // Left title pill
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.arc(box.left + 4, hy, 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '600 10.5px ' + FONT_SANS;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('最高得分', box.left + 12, hy + 0.4);

    // Right title pill
    ctx.fillStyle = COLORS.cyan;
    ctx.beginPath();
    ctx.arc(box.right - 4, hy, 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '600 10.5px ' + FONT_SANS;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#bae6fd';
    ctx.fillText('平均存活帧', box.right - 12, hy + 0.4);

    // Center compact stat summary when history has data
    if (Array.isArray(history) && history.length > 0 && width >= 390) {
      let peakScore = 0;
      for (let i = 0; i < history.length; i++) {
        const s = safeNumber(history[i].maxScore, 0);
        if (s > peakScore) peakScore = s;
      }
      const firstGen = safeNumber(history[0].generation, 1);
      const latestGen = safeNumber(history[history.length - 1].generation, history.length);
      const genSpanText = firstGen === latestGen ? ('第 ' + latestGen + ' 代') : ('G' + firstGen + '–G' + latestGen);
      ctx.font = '500 9.5px ' + FONT_MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = COLORS.textMuted;
      ctx.fillText(genSpanText + '  ·  峰值 ' + peakScore + ' 分', (box.left + box.right) * 0.5, hy + 0.4);
    }
  }

  function _drawXAxisTicks(ctx, box, history, hoverIndex, hoverPillSpan) {
    const len = history.length;
    if (len === 0) return;

    ctx.font = '500 9.5px ' + FONT_MONO;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const ty = box.bottom + 7;

    if (len === 1) {
      if (hoverIndex === 0) return;
      const gen = safeNumber(history[0].generation, 1);
      const x = box.left + box.width * 0.5;
      ctx.fillStyle = COLORS.textSecondary;
      ctx.fillText('G' + gen, x, ty);
      return;
    }

    const lastGen = safeNumber(history[len - 1].generation, len);
    const maxLabelW = ctx.measureText('G' + lastGen).width;
    const minSpacing = Math.max(32, maxLabelW + 14);
    const maxTicks = Math.max(2, Math.floor(box.width / minSpacing));
    const stride = Math.max(1, Math.ceil((len - 1) / (maxTicks - 1)));

    const indices = [];
    for (let i = 0; i < len; i += stride) {
      indices.push(i);
    }
    const lastIdx = len - 1;
    if (indices[indices.length - 1] !== lastIdx) {
      const prevX = box.left + (indices[indices.length - 1] / lastIdx) * box.width;
      const lastX = box.right;
      if (lastX - prevX < minSpacing * 0.98 && indices.length > 1) {
        indices.pop();
      }
      indices.push(lastIdx);
    }

    for (let k = 0; k < indices.length; k++) {
      const idx = indices[k];
      const gen = safeNumber(history[idx].generation, idx + 1);
      const x = box.left + (idx / lastIdx) * box.width;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.beginPath();
      ctx.moveTo(x, box.bottom);
      ctx.lineTo(x, box.bottom + 3.5);
      ctx.stroke();

      if (hoverPillSpan) {
        const halfLabel = maxLabelW * 0.5 + 4;
        if (x + halfLabel > hoverPillSpan.left && x - halfLabel < hoverPillSpan.right) {
          continue;
        }
      }

      ctx.fillStyle = idx === hoverIndex ? COLORS.textPrimary : COLORS.textSecondary;
      ctx.fillText('G' + gen, x, ty);
    }
  }

  function _drawSeriesAreaAndStroke(ctx, pts, box, strokeColor, topFillRgba, bottomFillRgba, lineWidth) {
    if (pts.length < 2) return;

    // Area gradient fill
    ctx.save();
    ctx.beginPath();
    _traceMonotonePath(ctx, pts);
    ctx.lineTo(pts[pts.length - 1].x, box.bottom);
    ctx.lineTo(pts[0].x, box.bottom);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, box.top, 0, box.bottom);
    grad.addColorStop(0, topFillRgba);
    grad.addColorStop(1, bottomFillRgba);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // Soft under-glow stroke
    ctx.save();
    ctx.beginPath();
    _traceMonotonePath(ctx, pts);
    ctx.strokeStyle = topFillRgba;
    ctx.lineWidth = lineWidth + 3.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // Crisp foreground stroke
    ctx.beginPath();
    _traceMonotonePath(ctx, pts);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }

  function _drawDot(ctx, x, y, r, color, haloAlpha) {
    if (haloAlpha > 0) {
      const halo = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 3.1);
      halo.addColorStop(0, color === COLORS.gold
        ? 'rgba(250, 204, 21, ' + haloAlpha.toFixed(3) + ')'
        : 'rgba(56, 189, 248, ' + haloAlpha.toFixed(3) + ')');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, r * 3.1, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#070e1d';
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, r * 0.55);
    ctx.strokeStyle = color;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, Math.max(1.3, r * 0.4), 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  /**
   * 2. Dual-Axis Evolution Curve
   */
  NS.renderChart = function renderChart(ctx, width, height, state, hoverIndex) {
    if (!ctx || width <= 0 || height <= 0) return;

    ctx.save();
    drawObsidianBackdrop(ctx, width, height, false);

    const box = _getChartBox(width, height);
    const history = state && Array.isArray(state.history) ? state.history : [];
    const scales = _computeChartScales(history);

    // Subtle inset plot well tint
    ctx.fillStyle = 'rgba(2, 6, 23, 0.28)';
    ctx.fillRect(box.left, box.top, box.width, box.height);

    const validHover = Number.isInteger(hoverIndex) && hoverIndex >= 0 && hoverIndex < history.length
      ? hoverIndex
      : -1;

    _drawChartAxesAndGrid(ctx, width, box, scales, history);

    if (history.length === 0) {
      // Friendly empty state with faint preview baseline
      ctx.save();
      ctx.setLineDash([2, 5]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(box.left, box.bottom - 1);
      ctx.lineTo(box.right, box.bottom - 1);
      ctx.stroke();
      ctx.restore();

      const msg = '等待第 1 代完成进化结算后绘制曲线...';
      ctx.font = '500 ' + (width < 460 ? 10.5 : 11.5) + 'px ' + FONT_SANS;
      const tw = ctx.measureText(msg).width;
      const pw = Math.min(box.width - 12, tw + 26);
      const ph = 30;
      const px = box.left + (box.width - pw) * 0.5;
      const py = box.top + (box.height - ph) * 0.5;
      roundedRectPath(ctx, px, py, pw, ph, 15);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = COLORS.textSecondary;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(msg, box.left + box.width * 0.5, box.top + box.height * 0.5 + 0.5, pw - 16);

      ctx.restore();
      return;
    }

    // Build series points and find peak maxScore index
    const scorePts = new Array(history.length);
    const framePts = new Array(history.length);
    let peakScoreIdx = 0;
    let peakScoreVal = -1;
    let peakFrameIdx = 0;
    let peakFrameVal = -1;

    for (let i = 0; i < history.length; i++) {
      const c = _pointCoords(i, history, box, scales);
      scorePts[i] = { x: c.x, y: c.yScore };
      framePts[i] = { x: c.x, y: c.yFrames };
      if (c.scoreVal > peakScoreVal) {
        peakScoreVal = c.scoreVal;
        peakScoreIdx = i;
      }
      if (c.frameVal > peakFrameVal) {
        peakFrameVal = c.frameVal;
        peakFrameIdx = i;
      }
    }

    // Draw Avg Frames curve underneath so Gold Max Score remains hero foreground
    if (history.length >= 2) {
      _drawSeriesAreaAndStroke(
        ctx,
        framePts,
        box,
        COLORS.cyan,
        'rgba(56, 189, 248, 0.22)',
        'rgba(56, 189, 248, 0.01)',
        2.0
      );
      _drawSeriesAreaAndStroke(
        ctx,
        scorePts,
        box,
        COLORS.gold,
        'rgba(250, 204, 21, 0.24)',
        'rgba(250, 204, 21, 0.01)',
        2.2
      );
    } else {
      // Single-generation vertical guide line for centered markers
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(scorePts[0].x, box.top);
      ctx.lineTo(scorePts[0].x, box.bottom);
      ctx.stroke();
      ctx.restore();
    }

    // Series markers (all dots when <= 35 points; sparse + peaks when > 35)
    const dense = history.length <= 35;
    const markerStep = dense ? 1 : Math.max(2, Math.ceil(history.length / 16));
    const singlePoint = history.length === 1;

    for (let i = 0; i < history.length; i++) {
      if (i === validHover) continue;
      const isEdge = i === 0 || i === history.length - 1;
      const isPeakScore = i === peakScoreIdx;
      const isPeakFrame = i === peakFrameIdx;
      const drawFrameDot = dense || isEdge || isPeakFrame || (i % markerStep === 0);
      const drawScoreDot = dense || isEdge || isPeakScore || (i % markerStep === 0);

      if (drawFrameDot) {
        _drawDot(
          ctx,
          framePts[i].x,
          framePts[i].y,
          singlePoint ? 5.2 : (isPeakFrame ? 3.5 : 2.6),
          COLORS.cyan,
          singlePoint ? 0.45 : (isPeakFrame ? 0.28 : 0)
        );
      }
      if (drawScoreDot) {
        _drawDot(
          ctx,
          scorePts[i].x,
          scorePts[i].y,
          singlePoint ? 5.6 : (isPeakScore ? 3.8 : 2.8),
          COLORS.gold,
          singlePoint ? 0.48 : (isPeakScore ? 0.34 : 0)
        );
      }
    }

    // Inline numeric labels for single data point so G1 reads clearly
    if (singlePoint) {
      const sVal = Math.max(0, safeNumber(history[0].maxScore, 0));
      const fVal = Math.round(Math.max(0, safeNumber(history[0].avgFrames, 0)));
      const cx = scorePts[0].x;
      ctx.font = '600 9.5px ' + FONT_MONO;
      ctx.textBaseline = 'middle';

      // Avoid colliding labels if both markers happen to share similar height
      const tooClose = Math.abs(scorePts[0].y - framePts[0].y) < 16;
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.gold;
      ctx.fillText(sVal + ' 分', cx + 11, scorePts[0].y + (tooClose ? -6 : 0));

      ctx.textAlign = 'right';
      ctx.fillStyle = COLORS.cyan;
      ctx.fillText(fVal + ' 帧', cx - 11, framePts[0].y + (tooClose ? 6 : 0));
    }

    // Precompute hover X-axis pill geometry so axis ticks yield cleanly to it
    let hoverPill = null;
    if (validHover >= 0) {
      const hGen = safeNumber(history[validHover].generation, validHover + 1);
      const pillText = 'G' + hGen;
      ctx.font = '700 9.5px ' + FONT_MONO;
      const pw = ctx.measureText(pillText).width + 10;
      const hx = scorePts[validHover].x;
      const px = clamp(hx - pw * 0.5, box.left - 2, box.right - pw + 2);
      hoverPill = { text: pillText, px: px, pw: pw, py: box.bottom + 4.5, left: px - 2, right: px + pw + 2 };
    }

    // X-axis generation ticks (decimated smartly; skip ticks colliding with hover pill)
    _drawXAxisTicks(ctx, box, history, validHover, hoverPill);

    // Hover vertical crosshair + glowing enlarged dots + crisp X-axis pill on top
    if (validHover >= 0 && hoverPill) {
      const hx = scorePts[validHover].x;
      const hyScore = scorePts[validHover].y;
      const hyFrames = framePts[validHover].y;

      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.46)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(hx, box.top);
      ctx.lineTo(hx, box.bottom);
      ctx.stroke();
      ctx.restore();

      _drawDot(ctx, hx, hyFrames, 5.2, COLORS.cyan, 0.52);
      _drawDot(ctx, hx, hyScore, 5.5, COLORS.gold, 0.56);

      roundedRectPath(ctx, hoverPill.px, hoverPill.py, hoverPill.pw, 15, 4);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.96)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
      ctx.lineWidth = 0.85;
      ctx.stroke();
      ctx.font = '700 9.5px ' + FONT_MONO;
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(hoverPill.text, hoverPill.px + hoverPill.pw * 0.5, hoverPill.py + 8);
    }

    ctx.restore();
  };

  /**
   * 3. Chart Hit-Test (shares exact _getChartBox geometry with renderChart)
   */
  NS.hitTestChart = function hitTestChart(px, py, width, height, history) {
    if (!Array.isArray(history) || history.length === 0) return null;
    if (!Number.isFinite(px) || !Number.isFinite(py) || width <= 0 || height <= 0) return null;

    const box = _getChartBox(width, height);
    if (px < box.left || px > box.right || py < box.top || py > box.bottom) {
      return null;
    }

    const len = history.length;
    const index = len === 1
      ? 0
      : clamp(Math.round(((px - box.left) / box.width) * (len - 1)), 0, len - 1);

    const scales = _computeChartScales(history);
    const coords = _pointCoords(index, history, box, scales);

    return {
      index: index,
      entry: history[index],
      x: coords.x,
      yScore: coords.yScore,
      yFrames: coords.yFrames,
      plotLeft: box.left,
      plotRight: box.right,
      plotTop: box.top,
      plotBottom: box.bottom,
    };
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
