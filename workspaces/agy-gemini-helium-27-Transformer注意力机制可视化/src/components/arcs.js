/**
 * Transformer Self-Attention Interactive Lab — Multi-Head Attention Arcs Renderer
 * Pure vanilla JavaScript, zero external dependencies.
 * Renders a Distill.pub / 3Blue1Brown-grade dual-rail symmetric SVG diagram.
 */
(function (root) {
  'use strict';

  const containerIds = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  let nextContainerId = 1;

  function getContainerId(container) {
    if (!containerIds || !container || typeof container !== 'object') {
      return 'arcs-0';
    }
    let id = containerIds.get(container);
    if (!id) {
      id = `arcs-${nextContainerId++}`;
      containerIds.set(container, id);
    }
    return id;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeColor(value, fallback) {
    const s = String(value == null ? '' : value).trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(s)) return s;
    if (/^rgba?\([\d.,\s%]+\)$/.test(s)) return s;
    if (/^var\(--[a-zA-Z0-9_-]+(?:\s*,\s*#[0-9a-fA-F]{3,8})?\)$/.test(s)) return s;
    return fallback;
  }

  function hexToRgba(hex, alpha) {
    const raw = String(hex || '').trim();
    const m = raw.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
    if (!m) return `rgba(59, 91, 219, ${alpha})`;
    let h = m[1];
    if (h.length === 3) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function clamp(num, lo, hi) {
    return num < lo ? lo : num > hi ? hi : num;
  }

  function toValidIndex(val, len) {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    if (!Number.isInteger(n) || n < 0 || n >= len) return null;
    return n;
  }

  function formatPct(weight, decimals) {
    const w = Number(weight) || 0;
    if (w <= 0) return '0%';
    const pct = w * 100;
    if (decimals === 1) {
      return `${pct.toFixed(1)}%`;
    }
    if (pct < 0.5) return '<1%';
    return `${Math.round(pct)}%`;
  }

  function computeEntropy(probs) {
    let h = 0;
    for (let i = 0; i < probs.length; i++) {
      const p = Number(probs[i]) || 0;
      if (p > 1e-12) h -= p * Math.log(p);
    }
    return h;
  }

  function isWideChar(ch) {
    return /[\u2e80-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch);
  }

  function measureTextUnits(text) {
    let units = 0;
    for (const ch of String(text || '')) {
      if (isWideChar(ch)) units += 1.02;
      else if (/[iIlj.,!:'"|;()\[\]]/.test(ch)) units += 0.36;
      else if (/[mwMW]/.test(ch)) units += 0.84;
      else if (/[A-Z]/.test(ch)) units += 0.68;
      else if (/[0-9]/.test(ch)) units += 0.58;
      else units += 0.56;
    }
    return Math.max(0.4, units);
  }

  function fitTokenText(rawText, maxInnerWidth, baseSize, minSize) {
    const str = String(rawText || '');
    const units = measureTextUnits(str);
    let fontSize = baseSize;
    if (units * fontSize > maxInnerWidth) {
      fontSize = clamp(maxInnerWidth / units, minSize, baseSize);
    }
    if (units * fontSize <= maxInnerWidth + 0.5) {
      return { display: str, fontSize: Number(fontSize.toFixed(2)) };
    }
    // Truncate gracefully by code point if an extremely long token still exceeds card width
    const chars = Array.from(str);
    let out = '';
    let acc = 0;
    const budget = maxInnerWidth / minSize - 0.9;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const u = measureTextUnits(ch);
      if (acc + u > budget) break;
      out += ch;
      acc += u;
    }
    return {
      display: out ? `${out}…` : '…',
      fontSize: minSize
    };
  }

  const ROLE_META = {
    det:     { label: '冠词/虚词', light: '#868E96', dark: '#64748B' },
    noun_a:  { label: '有生名词',  light: '#3B5BDB', dark: '#748FFC' },
    noun_o:  { label: '客体/地点', light: '#0C8599', dark: '#3BC9DB' },
    noun_g:  { label: '名词',      light: '#4C6EF5', dark: '#91A7FF' },
    pronoun: { label: '代词',      light: '#D97706', dark: '#F5A524' },
    verb:    { label: '动词',      light: '#0CA678', dark: '#2DD4A3' },
    aux:     { label: '助/系动词', light: '#2F9E44', dark: '#69DB7C' },
    conj:    { label: '连词',      light: '#1098AD', dark: '#66D9E8' },
    adv:     { label: '副词',      light: '#E8590C', dark: '#FF922B' },
    adj_a:   { label: '状态形容词', light: '#C2255C', dark: '#F06595' },
    adj_o:   { label: '空间形容词', light: '#7048E8', dark: '#B197FC' },
    adj_g:   { label: '形容词',    light: '#9C36B5', dark: '#DA77F2' },
    clf:     { label: '量词/数词', light: '#B08900', dark: '#FCC419' },
    prep:    { label: '介词',      light: '#1C7ED6', dark: '#74C0FC' },
    punct:   { label: '标点',      light: '#ADB5BD', dark: '#475569' }
  };

  function getPalette(isDark) {
    if (isDark) {
      return {
        isDark: true,
        cardBg: 'var(--surface, #161C28)',
        cardBgActive: 'var(--surface-elev, #1D2535)',
        cardBgMuted: 'var(--surface-muted, #111622)',
        cardStroke: 'var(--border, #2D374A)',
        cardStrokeSoft: 'var(--border-soft, #222B3C)',
        cardStrokeMasked: '#334155',
        textPrimary: 'var(--text, #E8EDF5)',
        textSecondary: 'var(--muted, #94A3B8)',
        textMuted: '#64748B',
        railBg: 'rgba(148, 163, 184, 0.10)',
        railStroke: 'rgba(148, 163, 184, 0.24)',
        railGuide: 'rgba(148, 163, 184, 0.14)',
        hatchStroke: 'rgba(148, 163, 184, 0.18)',
        hatchBg: 'rgba(17, 22, 34, 0.88)',
        pillBg: 'var(--surface-elev, #1B2333)',
        pillBorder: 'rgba(148, 163, 184, 0.22)',
        pillText: 'var(--text, #E2E8F0)',
        pillZeroBg: '#121723',
        pillZeroBorder: 'rgba(100, 116, 139, 0.24)',
        pillZeroText: '#64748B',
        pillActiveText: '#0B1020',
        floatBg: '#182032',
        posColor: 'var(--pos, #2DD4A3)',
        posBg: 'rgba(45, 212, 163, 0.16)',
        posBorder: 'rgba(45, 212, 163, 0.42)',
        negColor: 'var(--neg, #FF6B6B)',
        negBg: 'rgba(255, 107, 107, 0.16)',
        negBorder: 'rgba(255, 107, 107, 0.42)',
        ctxDot: '#F5A524',
        trackBg: 'rgba(148, 163, 184, 0.14)',
        mergedAccent: '#6E8EFF',
        mergedAccentSoft: 'rgba(110, 142, 255, 0.14)',
        shadowColor: '#000000',
        shadowOpacity: '0.42',
        haloOpacity: 0.34,
        stepHighlight: '#6E8EFF'
      };
    }
    return {
      isDark: false,
      cardBg: 'var(--surface, #FFFFFF)',
      cardBgActive: 'var(--surface-elev, #F8FAFC)',
      cardBgMuted: 'var(--surface-muted, #F1F5F9)',
      cardStroke: 'var(--border, #CBD5E1)',
      cardStrokeSoft: 'var(--border-soft, #E2E8F0)',
      cardStrokeMasked: '#CBD5E1',
      textPrimary: 'var(--text, #141923)',
      textSecondary: 'var(--muted, #5C6676)',
      textMuted: '#94A3B8',
      railBg: 'rgba(15, 23, 42, 0.045)',
      railStroke: 'rgba(100, 116, 139, 0.25)',
      railGuide: 'rgba(148, 163, 184, 0.24)',
      hatchStroke: 'rgba(148, 163, 184, 0.30)',
      hatchBg: 'rgba(241, 245, 249, 0.90)',
      pillBg: 'var(--surface, #FFFFFF)',
      pillBorder: 'rgba(148, 163, 184, 0.36)',
      pillText: 'var(--text, #1E293B)',
      pillZeroBg: '#F1F5F9',
      pillZeroBorder: 'rgba(148, 163, 184, 0.30)',
      pillZeroText: '#8E99AA',
      pillActiveText: '#FFFFFF',
      floatBg: '#FFFFFF',
      posColor: 'var(--pos, #099268)',
      posBg: 'rgba(12, 166, 120, 0.11)',
      posBorder: 'rgba(12, 166, 120, 0.34)',
      negColor: 'var(--neg, #C92A2A)',
      negBg: 'rgba(224, 49, 49, 0.10)',
      negBorder: 'rgba(224, 49, 49, 0.32)',
      ctxDot: '#D97706',
      trackBg: 'rgba(15, 23, 42, 0.08)',
      mergedAccent: '#3B5BDB',
      mergedAccentSoft: 'rgba(59, 91, 219, 0.09)',
      shadowColor: '#0F172A',
      shadowOpacity: '0.11',
      haloOpacity: 0.24,
      stepHighlight: '#3B5BDB'
    };
  }

  function getHeadColor(headObj, isDark) {
    if (!headObj) return isDark ? '#6E8EFF' : '#3B5BDB';
    const raw = isDark ? (headObj.colorDark || headObj.color) : headObj.color;
    return sanitizeColor(raw, isDark ? '#6E8EFF' : '#3B5BDB');
  }

  function getLightPillFill(color) {
    // Darken slightly bright light-mode emerald/amber for crisp white text contrast on active pills
    const map = {
      '#0CA678': '#099268',
      '#D97706': '#B45309'
    };
    return map[color.toUpperCase()] || color;
  }

  function buildCubicPath(x1, y1, x2, y2, tension) {
    const dy = y2 - y1;
    const cy1 = y1 + dy * tension;
    const cy2 = y2 - dy * tension;
    return {
      d: `M ${x1.toFixed(2)} ${y1.toFixed(2)} C ${x1.toFixed(2)} ${cy1.toFixed(2)}, ${x2.toFixed(2)} ${cy2.toFixed(2)}, ${x2.toFixed(2)} ${y2.toFixed(2)}`,
      midX: 0.125 * x1 + 0.375 * x1 + 0.375 * x2 + 0.125 * x2,
      midY: 0.125 * y1 + 0.375 * cy1 + 0.375 * cy2 + 0.125 * y2
    };
  }

  function computeLayout(tokens, hasDelta) {
    const padLeft = 60;
    const padRight = 24;
    const cardGap = 8;

    const slots = tokens.map((tok) => {
      const estWidth = measureTextUnits(tok.text) * 13.5 + 22;
      const slotW = Math.round(clamp(Math.ceil(estWidth), 74, 134));
      const cardW = slotW - cardGap;
      return { slotW, cardW };
    });

    // If total width for N tokens is modest, enforce a slight extra cushion so sparse sentences look grand
    let totalSlotsW = 0;
    for (let i = 0; i < slots.length; i++) totalSlotsW += slots[i].slotW;
    const minContentW = Math.min(720, Math.max(420, slots.length * 76));
    if (totalSlotsW < minContentW && slots.length > 0) {
      const extra = (minContentW - totalSlotsW) / slots.length;
      totalSlotsW = 0;
      for (let i = 0; i < slots.length; i++) {
        slots[i].slotW += extra;
        slots[i].cardW = slots[i].slotW - cardGap;
        totalSlotsW += slots[i].slotW;
      }
    }

    let cursorX = padLeft;
    for (let i = 0; i < slots.length; i++) {
      slots[i].x = cursorX + cardGap / 2;
      slots[i].cx = cursorX + slots[i].slotW / 2;
      cursorX += slots[i].slotW;
    }

    const svgW = Math.round(cursorX + padRight);
    const queryCardY = 20;
    const queryCardH = 54;
    const arcTopY = queryCardY + queryCardH; // 74
    const arcBotY = 254;                     // 180px sweeping bezier field
    const pillY = 259;
    const pillH = 20;
    const keyCardY = 285;
    const keyCardH = 58;
    const deltaY = 351;
    const deltaH = 19;
    const svgH = hasDelta ? 382 : 358;
    const minDisplayW = Math.min(svgW, Math.max(620, Math.round(svgW * 0.78)));

    return {
      slots,
      svgW,
      svgH,
      minDisplayW,
      padLeft,
      padRight,
      queryCardY,
      queryCardH,
      arcTopY,
      arcBotY,
      pillY,
      pillH,
      keyCardY,
      keyCardH,
      deltaY,
      deltaH
    };
  }

  function renderSummaryBar(ctxInfo) {
    const {
      tokens,
      activeQuery,
      activeRow,
      isCausal,
      isMerged,
      activeHeadIdx,
      heads,
      headColor,
      entropy,
      locked,
      pairLabel,
      hasDelta,
      isDark
    } = ctxInfo;

    const qTok = tokens[activeQuery];
    const qRole = (ROLE_META[qTok.role] || ROLE_META.noun_g).label;
    const qCtxHtml = qTok.ctx
      ? `<span class="arcs-ctx-chip" title="${escapeHtml(qTok.ctxReason || '含前层语境语义残差')}">` +
          `<span class="arcs-ctx-dot" aria-hidden="true"></span>ctx` +
        `</span>`
      : '';

    const ranked = [];
    for (let j = 0; j < tokens.length; j++) {
      if (isCausal && j > activeQuery) continue;
      ranked.push({ idx: j, tok: tokens[j], w: Number(activeRow[j]) || 0 });
    }
    ranked.sort((a, b) => b.w - a.w);
    const top3 = ranked.slice(0, 3);

    const topChipsHtml = top3.map((item) => {
      let dotColor = headColor;
      if (isMerged && heads.length > 0) {
        let bestH = 0;
        let bestW = -1;
        for (let h = 0; h < heads.length; h++) {
          const hw = Number(heads[h].weights[activeQuery][item.idx]) || 0;
          if (hw > bestW) {
            bestW = hw;
            bestH = h;
          }
        }
        dotColor = getHeadColor(heads[bestH].head, isDark);
      }
      const dupText = tokens.filter((t) => t.text === item.tok.text).length > 1;
      const idxNote = dupText ? `<span class="arcs-top-idx">#${item.idx}</span>` : '';
      return (
        `<span class="arcs-top-chip" data-key="${item.idx}" title="Key #${item.idx} ${escapeHtml(item.tok.text)} · ${formatPct(item.w, 1)}">` +
          `<span class="arcs-dot" style="background:${dotColor}" aria-hidden="true"></span>` +
          `<span class="arcs-top-tok">${escapeHtml(item.tok.text)}</span>` +
          idxNote +
          `<strong class="arcs-top-pct">${formatPct(item.w, 0)}</strong>` +
        `</span>`
      );
    }).join('');

    const unmaskedCount = Math.max(1, isCausal ? activeQuery + 1 : tokens.length);
    const maxH = Math.log(unmaskedCount);
    const entropyTitle = `香农熵 H = -Σ p·ln(p)（当前最大可能熵 ≈ ${maxH.toFixed(2)} nats；越小越聚焦，越大越均匀）`;

    const causalChip = isCausal
      ? `<span class="arcs-meta-chip arcs-causal-chip" title="已启用解码器因果掩码：未来位置 j > i 被屏蔽为 -∞ → 0%">因果掩码</span>`
      : '';

    const diffChip = hasDelta && pairLabel
      ? `<span class="arcs-meta-chip arcs-diff-chip" title="对比差异叠加">${escapeHtml(pairLabel)}</span>`
      : '';

    const modeLabel = isMerged
      ? '4头均值'
      : escapeHtml(`${heads[activeHeadIdx].head.shortName || `Head ${activeHeadIdx + 1}`}`);

    const lockText = locked ? '已锁定 · Esc 解锁' : '点击词卡锁定 · 悬停预览';
    const lockClass = locked ? 'lock-chip is-locked' : 'lock-chip';

    return (
      `<div class="arcs-summary">` +
        `<div class="arcs-summary-left">` +
          `<span class="arcs-q-badge" title="Query #${activeQuery} · ${escapeHtml(qRole)}">` +
            `<span class="arcs-q-tag" style="color:${headColor}">Q<sub>${activeQuery}</sub></span>` +
            `<span class="arcs-q-tok">${escapeHtml(qTok.text)}</span>` +
            qCtxHtml +
          `</span>` +
          `<span class="arcs-arrow" aria-hidden="true">→</span>` +
          `<span class="arcs-top-group" aria-label="最受关注的 Top-3 目标词">` +
            `<span class="arcs-summary-label">${modeLabel} Top-${top3.length}</span>` +
            topChipsHtml +
          `</span>` +
        `</div>` +
        `<div class="arcs-summary-right">` +
          causalChip +
          diffChip +
          `<span class="arcs-entropy-chip" title="${escapeHtml(entropyTitle)}">` +
            `<span class="arcs-entropy-sym">H</span>` +
            `<span class="arcs-entropy-val">${Number.isFinite(entropy) ? entropy.toFixed(2) : '0.00'}</span>` +
            `<span class="arcs-entropy-unit">nats</span>` +
          `</span>` +
          `<span class="${lockClass}" data-locked="${locked ? '1' : '0'}">${escapeHtml(lockText)}</span>` +
        `</div>` +
      `</div>`
    );
  }

  function renderLegendBar(ctxInfo) {
    const { isMerged, heads, activeHeadIdx, tokens, isDark, isCausal } = ctxInfo;
    const hasAnyCtx = tokens.some((t) => Boolean(t.ctx));

    if (isMerged) {
      const items = heads.map((hd) => {
        const c = getHeadColor(hd.head, isDark);
        const label = `${hd.head.shortName} · ${hd.head.name}`;
        return (
          `<span class="arcs-legend-item" data-head="${hd.head.id}" title="${escapeHtml(hd.head.enName || hd.head.name)}">` +
            `<span class="arcs-legend-swatch" style="background:${c}" aria-hidden="true"></span>` +
            `<span>${escapeHtml(label)}</span>` +
          `</span>`
        );
      }).join('');

      const extraHint = isCausal
        ? `<span class="arcs-legend-note">斜纹虚线 = -∞ → 0%</span>`
        : `<span class="arcs-legend-note">平行彩线展示 4 头分工 · 词卡底条为各头占比</span>`;

      return (
        `<div class="arcs-legend arcs-legend-merged">` +
          `<div class="arcs-legend-items">${items}</div>` +
          extraHint +
        `</div>`
      );
    }

    const activeHead = heads[activeHeadIdx].head;
    const c = getHeadColor(activeHead, isDark);
    const ctxLegend = hasAnyCtx
      ? `<span class="arcs-legend-item" title="该 Token 带有来自前层的语境语义残差 C_i">` +
          `<span class="arcs-ctx-dot" aria-hidden="true"></span>` +
          `<span>含语境残差 (ctx)</span>` +
        `</span>`
      : '';
    const maskLegend = isCausal
      ? `<span class="arcs-legend-item"><span class="arcs-legend-mask-swatch" aria-hidden="true"></span><span>未来遮蔽 (-∞ → 0%)</span></span>`
      : '';

    return (
      `<div class="arcs-legend arcs-legend-single">` +
        `<div class="arcs-legend-items">` +
          `<span class="arcs-legend-item">` +
            `<span class="arcs-legend-swatch" style="background:${c}" aria-hidden="true"></span>` +
            `<strong>${escapeHtml(activeHead.shortName)} · ${escapeHtml(activeHead.name)}</strong>` +
            `<span class="arcs-legend-en">${escapeHtml(activeHead.enName || '')}</span>` +
          `</span>` +
          ctxLegend +
          maskLegend +
        `</div>` +
        `<span class="arcs-legend-note">线宽与透明度严格对应 Softmax 权重 · 悬停 Key 词查看精确值</span>` +
      `</div>`
    );
  }

  function renderDefs(idPrefix, palette, headColor) {
    return (
      `<defs>` +
        `<pattern id="${idPrefix}-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
          `<rect width="7" height="7" fill="${palette.hatchBg}"/>` +
          `<line x1="0" y1="0" x2="0" y2="7" stroke="${palette.hatchStroke}" stroke-width="1.6"/>` +
        `</pattern>` +
        `<filter id="${idPrefix}-card-shadow" x="-18%" y="-22%" width="136%" height="156%">` +
          `<feDropShadow dx="0" dy="3" stdDeviation="4.5" flood-color="${palette.shadowColor}" flood-opacity="${palette.shadowOpacity}"/>` +
        `</filter>` +
        `<filter id="${idPrefix}-pill-shadow" x="-25%" y="-35%" width="150%" height="185%">` +
          `<feDropShadow dx="0" dy="2" stdDeviation="3.5" flood-color="${palette.shadowColor}" flood-opacity="${palette.isDark ? '0.5' : '0.16'}"/>` +
        `</filter>` +
        `<linearGradient id="${idPrefix}-axis-fade" x1="0" y1="0" x2="0" y2="1">` +
          `<stop offset="0%" stop-color="${headColor}" stop-opacity="0.45"/>` +
          `<stop offset="100%" stop-color="${headColor}" stop-opacity="0.12"/>` +
        `</linearGradient>` +
      `</defs>`
    );
  }

  function renderRailChrome(layout, palette, idPrefix, activeStep) {
    const qMidY = layout.queryCardY + layout.queryCardH / 2;
    const kMidY = layout.keyCardY + layout.keyCardH / 2;
    const qFocus = activeStep === 3 || activeStep === 6;
    const kFocus = activeStep === 3 || activeStep === 5;
    const qStroke = qFocus ? palette.stepHighlight : palette.railStroke;
    const kStroke = kFocus ? palette.stepHighlight : palette.railStroke;
    const xRight = layout.svgW - layout.padRight;

    return (
      `<g class="arcs-chrome" pointer-events="none">` +
        `<line x1="${layout.padLeft - 6}" y1="${qMidY}" x2="${xRight}" y2="${qMidY}" stroke="${palette.railGuide}" stroke-width="1" stroke-dasharray="3 4"/>` +
        `<line x1="${layout.padLeft - 6}" y1="${kMidY}" x2="${xRight}" y2="${kMidY}" stroke="${palette.railGuide}" stroke-width="1" stroke-dasharray="3 4"/>` +
        // Left vertical flow indicator
        `<line x1="27" y1="${qMidY + 21}" x2="27" y2="${kMidY - 24}" stroke="url(#${idPrefix}-axis-fade)" stroke-width="1.4" stroke-linecap="round"/>` +
        `<polygon points="27,${kMidY - 20} 23.5,${kMidY - 27} 30.5,${kMidY - 27}" fill="${palette.textMuted}" opacity="0.55"/>` +
        // Q axis badge
        `<g transform="translate(8, ${qMidY - 17})">` +
          `<rect x="0" y="0" width="38" height="34" rx="8" fill="${palette.railBg}" stroke="${qStroke}" stroke-width="${qFocus ? 1.5 : 1}"/>` +
          `<text x="19" y="16" text-anchor="middle" font-size="12.5" font-weight="700" fill="${palette.textPrimary}" font-family="ui-serif, Georgia, 'Times New Roman', serif" font-style="italic">Q</text>` +
          `<text x="19" y="27.5" text-anchor="middle" font-size="8.2" font-weight="600" fill="${palette.textSecondary}" letter-spacing="0.03em">Query</text>` +
        `</g>` +
        // K axis badge
        `<g transform="translate(8, ${kMidY - 17})">` +
          `<rect x="0" y="0" width="38" height="34" rx="8" fill="${palette.railBg}" stroke="${kStroke}" stroke-width="${kFocus ? 1.5 : 1}"/>` +
          `<text x="19" y="16" text-anchor="middle" font-size="12.5" font-weight="700" fill="${palette.textPrimary}" font-family="ui-serif, Georgia, 'Times New Roman', serif" font-style="italic">K</text>` +
          `<text x="19" y="27.5" text-anchor="middle" font-size="8.2" font-weight="600" fill="${palette.textSecondary}" letter-spacing="0.03em">Key</text>` +
        `</g>` +
      `</g>`
    );
  }

  function renderSingleCurves(ctxInfo) {
    const {
      layout,
      tokens,
      activeQuery,
      activeKey,
      activeRow,
      isCausal,
      activeHeadIdx,
      headColor,
      palette
    } = ctxInfo;

    const qSlot = layout.slots[activeQuery];
    const items = [];

    for (let j = 0; j < tokens.length; j++) {
      if (isCausal && j > activeQuery) continue;
      const w = Math.max(0, Number(activeRow[j]) || 0);
      const kSlot = layout.slots[j];
      const dx = Math.abs(kSlot.cx - qSlot.cx);
      const tension = 0.50 + Math.min(0.14, dx / 1800);
      const bez = buildCubicPath(qSlot.cx, layout.arcTopY, kSlot.cx, layout.arcBotY, tension);
      const strokeW = 0.8 + Math.pow(w, 0.78) * 11.5;
      const baseOpacity = 0.07 + Math.pow(w, 0.70) * 0.88;
      items.push({ j, w, bez, strokeW, baseOpacity, kSlot });
    }

    // Paint weakest first so strongest lines stay crisp on top; selected Key paints last
    items.sort((a, b) => {
      const aSel = a.j === activeKey ? 1 : 0;
      const bSel = b.j === activeKey ? 1 : 0;
      if (aSel !== bSel) return aSel - bSel;
      return a.w - b.w;
    });

    const parts = [];
    const anchorParts = [];
    let midPill = null;

    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      const isSelected = activeKey !== null && it.j === activeKey;
      const hasFocus = activeKey !== null;

      let opacity = it.baseOpacity;
      if (hasFocus && !isSelected) {
        opacity = Math.max(0.05, opacity * 0.40);
      } else if (isSelected) {
        opacity = Math.min(1, Math.max(opacity, 0.92));
      }

      if (isSelected) {
        parts.push(
          `<path class="arcs-curve-halo" d="${it.bez.d}" fill="none" stroke="${headColor}" ` +
          `stroke-width="${(it.strokeW + 9).toFixed(2)}" stroke-opacity="${palette.haloOpacity}" ` +
          `stroke-linecap="round"/>`
        );
      }

      parts.push(
        `<path class="arcs-curve${isSelected ? ' is-selected' : ''}" d="${it.bez.d}" fill="none" ` +
        `stroke="${headColor}" stroke-width="${it.strokeW.toFixed(2)}" ` +
        `stroke-opacity="${opacity.toFixed(3)}" stroke-linecap="round" ` +
        `data-head="${activeHeadIdx}" data-key="${it.j}" data-weight="${it.w.toFixed(6)}" data-masked="0"/>`
      );

      if (it.w >= 0.015 || isSelected) {
        const dotR = clamp(1.5 + Math.pow(it.w, 0.62) * 2.6, 1.5, 4.2);
        anchorParts.push(
          `<circle cx="${it.kSlot.cx.toFixed(2)}" cy="${layout.arcBotY}" r="${dotR.toFixed(2)}" ` +
          `fill="${headColor}" fill-opacity="${Math.min(1, opacity + 0.12).toFixed(3)}"/>`
        );
      }

      if (isSelected) {
        midPill = {
          x: clamp(it.bez.midX, layout.padLeft + 34, layout.svgW - layout.padRight - 34),
          y: clamp(it.bez.midY, layout.arcTopY + 22, layout.arcBotY - 22),
          label: formatPct(it.w, 1),
          color: headColor
        };
      }
    }

    // Query departure anchor port
    anchorParts.push(
      `<circle cx="${qSlot.cx.toFixed(2)}" cy="${layout.arcTopY}" r="4.2" fill="${headColor}" stroke="${palette.cardBg}" stroke-width="1.5"/>`
    );

    return {
      curvesSvg: `<g class="arcs-curves" pointer-events="none">${parts.join('')}${anchorParts.join('')}</g>`,
      midPill
    };
  }

  function renderMergedCurves(ctxInfo) {
    const {
      layout,
      tokens,
      activeQuery,
      activeKey,
      activeRow,
      isCausal,
      heads,
      isDark,
      palette
    } = ctxInfo;

    const qSlot = layout.slots[activeQuery];
    const qMaxOff = Math.max(0, (qSlot.cardW - 18) / 2);
    const curves = [];

    for (let h = 0; h < heads.length; h++) {
      const hd = heads[h];
      const color = getHeadColor(hd.head, isDark);
      const rawOff = (h - (heads.length - 1) / 2) * 6.5;
      const qOff = clamp(rawOff, -qMaxOff, qMaxOff);
      const x1 = qSlot.cx + qOff;

      for (let j = 0; j < tokens.length; j++) {
        if (isCausal && j > activeQuery) continue;
        const w = Math.max(0, Number(hd.weights[activeQuery][j]) || 0);
        if (w < 0.02) continue; // Suppress ultra-faint strands in Merged view

        const kSlot = layout.slots[j];
        const kMaxOff = Math.max(0, (kSlot.cardW - 18) / 2);
        const kOff = clamp(rawOff, -kMaxOff, kMaxOff);
        const x2 = kSlot.cx + kOff;
        const dx = Math.abs(kSlot.cx - qSlot.cx);
        // Same tension across parallel heads prevents unnecessary self-intersections
        const tension = 0.50 + Math.min(0.14, dx / 1800);
        const bez = buildCubicPath(x1, layout.arcTopY, x2, layout.arcBotY, tension);

        const isWhisper = w < 0.04;
        const strokeW = isWhisper ? 0.72 : 0.8 + Math.pow(w, 0.78) * 9.0;
        const baseOpacity = isWhisper ? 0.09 : 0.14 + Math.pow(w, 0.70) * 0.78;
        curves.push({ h, j, w, color, bez, strokeW, baseOpacity, isWhisper, x1, x2 });
      }
    }

    curves.sort((a, b) => {
      const aSel = a.j === activeKey ? 1 : 0;
      const bSel = b.j === activeKey ? 1 : 0;
      if (aSel !== bSel) return aSel - bSel;
      return a.w - b.w;
    });

    const parts = [];
    const anchorParts = [];

    for (let i = 0; i < curves.length; i++) {
      const c = curves[i];
      const isSelected = activeKey !== null && c.j === activeKey;
      const hasFocus = activeKey !== null;

      let opacity = c.baseOpacity;
      if (hasFocus && !isSelected) {
        opacity = c.isWhisper ? 0.04 : Math.max(0.06, opacity * 0.22);
      } else if (isSelected && !c.isWhisper) {
        opacity = Math.min(0.98, opacity + 0.16);
      }

      if (isSelected && !c.isWhisper) {
        parts.push(
          `<path class="arcs-curve-halo" d="${c.bez.d}" fill="none" stroke="${c.color}" ` +
          `stroke-width="${(c.strokeW + 6.5).toFixed(2)}" stroke-opacity="${(palette.haloOpacity * 0.8).toFixed(3)}" ` +
          `stroke-linecap="round"/>`
        );
      }

      parts.push(
        `<path class="arcs-curve${isSelected ? ' is-selected' : ''}" d="${c.bez.d}" fill="none" ` +
        `stroke="${c.color}" stroke-width="${c.strokeW.toFixed(2)}" ` +
        `stroke-opacity="${opacity.toFixed(3)}" stroke-linecap="round" ` +
        `data-head="${c.h}" data-key="${c.j}" data-weight="${c.w.toFixed(6)}" data-masked="0"/>`
      );

      if (!c.isWhisper && (c.w >= 0.08 || isSelected)) {
        anchorParts.push(
          `<circle cx="${c.x2.toFixed(2)}" cy="${layout.arcBotY}" r="${clamp(1.4 + c.w * 2.5, 1.4, 3.1).toFixed(2)}" ` +
          `fill="${c.color}" fill-opacity="${Math.min(1, opacity + 0.12).toFixed(3)}"/>`
        );
      }
    }

    // 4 multi-head fiber ports along bottom edge of active Query card
    for (let h = 0; h < heads.length; h++) {
      const color = getHeadColor(heads[h].head, isDark);
      const rawOff = (h - (heads.length - 1) / 2) * 6.5;
      const qOff = clamp(rawOff, -qMaxOff, qMaxOff);
      anchorParts.push(
        `<circle cx="${(qSlot.cx + qOff).toFixed(2)}" cy="${layout.arcTopY}" r="3.0" ` +
        `fill="${color}" stroke="${palette.cardBg}" stroke-width="1.2"/>`
      );
    }

    let midPill = null;
    if (activeKey !== null && !(isCausal && activeKey > activeQuery)) {
      const kSlot = layout.slots[activeKey];
      const dx = Math.abs(kSlot.cx - qSlot.cx);
      const tension = 0.50 + Math.min(0.14, dx / 1800);
      const centerBez = buildCubicPath(qSlot.cx, layout.arcTopY, kSlot.cx, layout.arcBotY, tension);
      const avgW = Math.max(0, Number(activeRow[activeKey]) || 0);
      midPill = {
        x: clamp(centerBez.midX, layout.padLeft + 44, layout.svgW - layout.padRight - 44),
        y: clamp(centerBez.midY, layout.arcTopY + 22, layout.arcBotY - 22),
        label: `均值 ${formatPct(avgW, 1)}`,
        color: palette.mergedAccent
      };
    }

    return {
      curvesSvg: `<g class="arcs-curves" pointer-events="none">${parts.join('')}${anchorParts.join('')}</g>`,
      midPill
    };
  }

  function renderQueryCards(ctxInfo) {
    const {
      layout,
      tokens,
      activeQuery,
      headColor,
      palette,
      idPrefix,
      isDark,
      activeStep
    } = ctxInfo;

    const out = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      const slot = layout.slots[i];
      const isActive = i === activeQuery;
      const roleInfo = ROLE_META[tok.role] || ROLE_META.noun_g;
      const roleColor = isDark ? roleInfo.dark : roleInfo.light;
      const fitted = fitTokenText(tok.text, slot.cardW - 14, 13.5, 9.8);
      const textY = layout.queryCardY + 32 + (fitted.fontSize - 13.5) * 0.1;

      const cardFill = isActive ? hexToRgba(headColor, isDark ? 0.16 : 0.085) : palette.cardBg;
      const cardStroke = isActive
        ? headColor
        : (activeStep === 1 || activeStep === 2 ? palette.stepHighlight : palette.cardStroke);
      const strokeW = isActive ? 2.0 : 1.05;
      const filterAttr = isActive ? ` filter="url(#${idPrefix}-card-shadow)"` : '';
      const barW = Math.max(18, slot.cardW - 16);
      const barX = slot.x + (slot.cardW - barW) / 2;

      const ctxDot = tok.ctx
        ? `<circle cx="${(slot.x + slot.cardW - 9).toFixed(2)}" cy="${layout.queryCardY + 10}" r="3.2" fill="${palette.ctxDot}" stroke="${palette.cardBg}" stroke-width="1"/>`
        : '';

      const idxLabel = isActive ? `Q${i}` : `${i}`;
      const aria = `Query ${i}: ${tok.text} (${roleInfo.label})${tok.ctx ? '，含语境残差' : ''}${isActive ? '，当前选中' : ''}`;
      const titleText = `Query #${i} · ${tok.text}（${roleInfo.label}）${tok.ctx ? `\n语境残差: ${tok.ctxReason || '来自前层的语义信息'}` : ''}`;

      out.push(
        `<g class="arcs-tok arcs-tok-query${isActive ? ' is-active' : ''}" ` +
          `data-side="query" data-idx="${i}" data-masked="0" ` +
          `role="button" tabindex="0" aria-label="${escapeHtml(aria)}" aria-pressed="${isActive ? 'true' : 'false'}" ` +
          `style="cursor:pointer" pointer-events="all">` +
          `<title>${escapeHtml(titleText)}</title>` +
          `<rect x="${slot.x.toFixed(2)}" y="${layout.queryCardY}" width="${slot.cardW.toFixed(2)}" height="${layout.queryCardH}" rx="10" ` +
            `fill="${cardFill}" stroke="${cardStroke}" stroke-width="${strokeW}"${filterAttr}/>` +
          `<text x="${(slot.x + 8).toFixed(2)}" y="${layout.queryCardY + 13}" font-size="9.5" font-weight="${isActive ? 700 : 500}" ` +
            `fill="${isActive ? headColor : palette.textMuted}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${idxLabel}</text>` +
          ctxDot +
          `<text x="${slot.cx.toFixed(2)}" y="${textY.toFixed(2)}" text-anchor="middle" font-size="${fitted.fontSize}" ` +
            `font-weight="${isActive ? 700 : 600}" fill="${palette.textPrimary}">${escapeHtml(fitted.display)}</text>` +
          `<rect x="${barX.toFixed(2)}" y="${layout.queryCardY + layout.queryCardH - 7}" width="${barW.toFixed(2)}" height="3.2" rx="1.6" ` +
            `fill="${isActive ? headColor : roleColor}" fill-opacity="${isActive ? '0.92' : '0.42'}"/>` +
        `</g>`
      );
    }

    return `<g class="arcs-rail arcs-rail-query">${out.join('')}</g>`;
  }

  function renderKeyCards(ctxInfo) {
    const {
      layout,
      tokens,
      activeQuery,
      activeKey,
      activeRow,
      isCausal,
      isMerged,
      heads,
      headColor,
      palette,
      idPrefix,
      isDark,
      activeStep,
      pairDelta,
      hasDelta
    } = ctxInfo;

    // Precompute max row sum across heads so merged 4-segment stacked bars reflect true relative mass
    let maxRowHeadSum = 0;
    let maxRowWeight = 0;
    for (let j = 0; j < tokens.length; j++) {
      if (isCausal && j > activeQuery) continue;
      const aw = Math.max(0, Number(activeRow[j]) || 0);
      if (aw > maxRowWeight) maxRowWeight = aw;
      if (isMerged) {
        let hs = 0;
        for (let h = 0; h < heads.length; h++) {
          hs += Math.max(0, Number(heads[h].weights[activeQuery][j]) || 0);
        }
        if (hs > maxRowHeadSum) maxRowHeadSum = hs;
      }
    }
    const barNorm = Math.max(0.01, maxRowHeadSum);
    const singleNorm = Math.max(0.01, maxRowWeight);

    const out = [];

    for (let j = 0; j < tokens.length; j++) {
      const tok = tokens[j];
      const slot = layout.slots[j];
      const isMasked = isCausal && j > activeQuery;
      const isSelected = activeKey !== null && j === activeKey;
      const w = isMasked ? 0 : Math.max(0, Number(activeRow[j]) || 0);
      const roleInfo = ROLE_META[tok.role] || ROLE_META.noun_g;
      const roleColor = isDark ? roleInfo.dark : roleInfo.light;
      const fitted = fitTokenText(tok.text, slot.cardW - 14, 13.5, 9.8);
      const textY = layout.keyCardY + 29 + (fitted.fontSize - 13.5) * 0.1;

      // Determine accent color for this Key card (dominant head in Merged View)
      let keyAccent = headColor;
      if (isMerged && !isMasked && heads.length > 0) {
        let bestH = 0;
        let bestW = -1;
        for (let h = 0; h < heads.length; h++) {
          const hw = Number(heads[h].weights[activeQuery][j]) || 0;
          if (hw > bestW) {
            bestW = hw;
            bestH = h;
          }
        }
        keyAccent = getHeadColor(heads[bestH].head, isDark);
      }

      // 1) Percentage pill above Key card
      const pillLabel = isMasked ? '-∞ · 0%' : formatPct(w, 0);
      const pillW = Math.min(slot.cardW + 4, isMasked ? 58 : Math.max(40, pillLabel.length * 6.8 + 16));
      const pillX = slot.cx - pillW / 2;

      let pillFill = palette.pillBg;
      let pillStroke = palette.pillBorder;
      let pillTextColor = palette.pillText;
      if (isMasked) {
        pillFill = palette.pillZeroBg;
        pillStroke = palette.pillZeroBorder;
        pillTextColor = palette.pillZeroText;
      } else if (isSelected) {
        pillFill = isDark ? keyAccent : getLightPillFill(keyAccent);
        pillStroke = pillFill;
        pillTextColor = palette.pillActiveText;
      } else if (w >= 0.08) {
        pillFill = hexToRgba(keyAccent, isDark ? 0.16 + Math.min(0.24, w * 0.35) : 0.08 + Math.min(0.18, w * 0.28));
        pillStroke = hexToRgba(keyAccent, isDark ? 0.45 : 0.35);
        pillTextColor = palette.textPrimary;
      } else if (activeStep === 5) {
        pillStroke = palette.stepHighlight;
      }

      // 2) Key card box
      let cardFill = palette.cardBg;
      let cardStroke = activeStep === 1 || activeStep === 2 ? palette.stepHighlight : palette.cardStroke;
      let strokeDash = '';
      let strokeW = 1.05;
      let filterAttr = '';

      if (isMasked) {
        cardFill = `url(#${idPrefix}-hatch)`;
        cardStroke = palette.cardStrokeMasked;
        strokeDash = ' stroke-dasharray="3.5 3"';
      } else if (isSelected) {
        cardFill = hexToRgba(keyAccent, isDark ? 0.15 : 0.075);
        cardStroke = keyAccent;
        strokeW = 2.0;
        filterAttr = ` filter="url(#${idPrefix}-card-shadow)"`;
      } else if (w >= 0.18) {
        cardFill = hexToRgba(keyAccent, isDark ? Math.min(0.12, w * 0.18) : Math.min(0.065, w * 0.10));
        cardStroke = hexToRgba(keyAccent, clamp(0.28 + w * 0.55, 0.28, 0.72));
      }

      // 3) Bottom bar inside Key card: 4-segment stacked bar in Merged View, weight meter in Single-head view
      const trackX = slot.x + 7;
      const trackW = Math.max(20, slot.cardW - 14);
      const trackY = layout.keyCardY + layout.keyCardH - 10;
      const trackH = 5.0;
      let barSvg = '';

      if (isMasked) {
        barSvg = `<rect x="${trackX.toFixed(2)}" y="${trackY}" width="${trackW.toFixed(2)}" height="3.2" rx="1.6" fill="${palette.trackBg}" opacity="0.5"/>`;
      } else if (isMerged) {
        const segs = [];
        let segX = trackX;
        const clipId = `${idPrefix}-kclip-${j}`;
        for (let h = 0; h < heads.length; h++) {
          const hw = Math.max(0, Number(heads[h].weights[activeQuery][j]) || 0);
          const sw = (hw / barNorm) * trackW;
          if (sw > 0.35) {
            segs.push(
              `<rect x="${segX.toFixed(2)}" y="${trackY}" width="${sw.toFixed(2)}" height="${trackH}" fill="${getHeadColor(heads[h].head, isDark)}"/>`
            );
            segX += sw;
          }
        }
        barSvg =
          `<clipPath id="${clipId}"><rect x="${trackX.toFixed(2)}" y="${trackY}" width="${trackW.toFixed(2)}" height="${trackH}" rx="2.5"/></clipPath>` +
          `<rect x="${trackX.toFixed(2)}" y="${trackY}" width="${trackW.toFixed(2)}" height="${trackH}" rx="2.5" fill="${palette.trackBg}"/>` +
          `<g clip-path="url(#${clipId})">${segs.join('')}</g>`;
      } else {
        const fillW = w > 0 ? clamp((w / singleNorm) * trackW, 2.5, trackW) : 0;
        barSvg =
          `<rect x="${trackX.toFixed(2)}" y="${trackY}" width="${trackW.toFixed(2)}" height="${trackH - 0.8}" rx="2.1" fill="${palette.trackBg}"/>` +
          (fillW > 0
            ? `<rect x="${trackX.toFixed(2)}" y="${trackY}" width="${fillW.toFixed(2)}" height="${trackH - 0.8}" rx="2.1" fill="${headColor}" fill-opacity="${clamp(0.35 + w * 0.8, 0.35, 1).toFixed(2)}"/>`
            : '');
      }

      const ctxDot = tok.ctx
        ? `<circle cx="${(slot.x + slot.cardW - 9).toFixed(2)}" cy="${layout.keyCardY + 10}" r="3.0" fill="${palette.ctxDot}" stroke="${palette.cardBg}" stroke-width="1" opacity="${isMasked ? '0.45' : '1'}"/>`
        : '';

      // 4) Optional 1A <-> 1B pair diff delta badge beneath Key card
      let deltaSvg = '';
      if (hasDelta && pairDelta && j < pairDelta.length) {
        const d = Number(pairDelta[j]);
        if (Number.isFinite(d) && Math.abs(d) >= 0.02) {
          const pct = Math.round(d * 100);
          if (pct !== 0) {
            const isPos = pct > 0;
            const dText = `${isPos ? '+' : ''}${pct}%`;
            const dW = Math.max(36, dText.length * 6.8 + 12);
            const dX = slot.cx - dW / 2;
            const dColor = isPos ? palette.posColor : palette.negColor;
            const dBg = isPos ? palette.posBg : palette.negBg;
            const dBorder = isPos ? palette.posBorder : palette.negBorder;
            deltaSvg =
              `<g class="arcs-delta-badge" pointer-events="none">` +
                `<line x1="${slot.cx.toFixed(2)}" y1="${layout.keyCardY + layout.keyCardH}" x2="${slot.cx.toFixed(2)}" y2="${layout.deltaY}" stroke="${dBorder}" stroke-width="1"/>` +
                `<rect x="${dX.toFixed(2)}" y="${layout.deltaY}" width="${dW.toFixed(2)}" height="${layout.deltaH}" rx="9.5" fill="${dBg}" stroke="${dBorder}" stroke-width="1"/>` +
                `<text x="${slot.cx.toFixed(2)}" y="${(layout.deltaY + 13).toFixed(2)}" text-anchor="middle" font-size="10.2" font-weight="700" fill="${dColor}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${escapeHtml(dText)}</text>` +
              `</g>`;
          }
        }
      }

      // Rich tooltip title
      let titleText = `Key #${j} · ${tok.text}（${roleInfo.label}）`;
      if (isMasked) {
        titleText += '\n因果掩码：未来位置 (j > i) 被设为 -∞，Softmax 权重 = 0%';
      } else if (isMerged) {
        titleText += `\n4 头均值权重：${formatPct(w, 1)}`;
        for (let h = 0; h < heads.length; h++) {
          const hw = Number(heads[h].weights[activeQuery][j]) || 0;
          titleText += `\n· ${heads[h].head.shortName} (${heads[h].head.name}): ${formatPct(hw, 1)}`;
        }
      } else {
        titleText += `\n注意力权重：${formatPct(w, 1)}`;
      }
      if (hasDelta && pairDelta && Number.isFinite(pairDelta[j]) && Math.abs(pairDelta[j]) >= 0.02) {
        const dp = Math.round(pairDelta[j] * 100);
        titleText += `\n句对差值：${dp > 0 ? '+' : ''}${dp}%`;
      }

      const roleDot = !isMasked
        ? `<circle cx="${(slot.x + 22).toFixed(2)}" cy="${layout.keyCardY + 9.5}" r="2.2" fill="${roleColor}" opacity="0.68"/>`
        : '';

      const aria = `Key ${j}: ${tok.text} (${roleInfo.label}), ${isMasked ? '因果掩码 0%' : `注意力权重 ${formatPct(w, 1)}`}`;

      out.push(
        `<g class="arcs-tok arcs-tok-key${isSelected ? ' is-selected' : ''}${isMasked ? ' is-masked' : ''}" ` +
          `data-side="key" data-idx="${j}" data-weight="${w.toFixed(6)}" data-masked="${isMasked ? '1' : '0'}" ` +
          `role="button" tabindex="0" aria-label="${escapeHtml(aria)}" ` +
          `style="cursor:pointer" pointer-events="all">` +
          `<title>${escapeHtml(titleText)}</title>` +
          // Pill above Key card
          `<g class="arcs-pct-pill" data-masked="${isMasked ? '1' : '0'}">` +
            `<rect x="${pillX.toFixed(2)}" y="${layout.pillY}" width="${pillW.toFixed(2)}" height="${layout.pillH}" rx="10" ` +
              `fill="${pillFill}" stroke="${pillStroke}" stroke-width="${isSelected ? 1.4 : 1}"/>` +
            `<text x="${slot.cx.toFixed(2)}" y="${(layout.pillY + 13.6).toFixed(2)}" text-anchor="middle" ` +
              `font-size="${isMasked ? '9.2' : '10.6'}" font-weight="${isSelected || w >= 0.15 ? 700 : 600}" ` +
              `fill="${pillTextColor}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${escapeHtml(pillLabel)}</text>` +
          `</g>` +
          // Key card rect & content
          `<rect x="${slot.x.toFixed(2)}" y="${layout.keyCardY}" width="${slot.cardW.toFixed(2)}" height="${layout.keyCardH}" rx="10" ` +
            `fill="${cardFill}" stroke="${cardStroke}" stroke-width="${strokeW}"${strokeDash}${filterAttr}/>` +
          `<text x="${(slot.x + 8).toFixed(2)}" y="${layout.keyCardY + 13}" font-size="9.5" font-weight="${isSelected ? 700 : 500}" ` +
            `fill="${isSelected && !isMasked ? keyAccent : palette.textMuted}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${j}</text>` +
          roleDot +
          ctxDot +
          `<text x="${slot.cx.toFixed(2)}" y="${textY.toFixed(2)}" text-anchor="middle" font-size="${fitted.fontSize}" ` +
            `font-weight="${isSelected || w >= 0.18 ? 700 : 600}" fill="${palette.textPrimary}" ` +
            `opacity="${isMasked ? '0.48' : '1'}">${escapeHtml(fitted.display)}</text>` +
          barSvg +
          deltaSvg +
        `</g>`
      );
    }

    return `<g class="arcs-rail arcs-rail-key">${out.join('')}</g>`;
  }

  function renderFloatingMidPill(midPill, palette, idPrefix) {
    if (!midPill) return '';
    const w = Math.max(54, Math.round(measureTextUnits(midPill.label) * 11.2 + 20));
    const h = 23;
    const x = midPill.x - w / 2;
    const y = midPill.y - h / 2;
    return (
      `<g class="arcs-mid-pill" pointer-events="none" filter="url(#${idPrefix}-pill-shadow)">` +
        `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w}" height="${h}" rx="11.5" ` +
          `fill="${palette.floatBg}" stroke="${midPill.color}" stroke-width="1.6"/>` +
        `<text x="${midPill.x.toFixed(2)}" y="${(midPill.y + 4.0).toFixed(2)}" text-anchor="middle" ` +
          `font-size="11.2" font-weight="700" fill="${palette.textPrimary}" ` +
          `font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${escapeHtml(midPill.label)}</text>` +
      `</g>`
    );
  }

  function bindSvgEvents(svg, callbacks) {
    if (!svg || typeof svg.addEventListener !== 'function') return;
    const cb = callbacks || {};
    let activeHoverKey = null;

    function getTokEl(target) {
      if (!target || typeof target.closest !== 'function') return null;
      const el = target.closest('[data-side][data-idx]');
      if (!el || !svg.contains(el)) return null;
      return el;
    }

    function readTokInfo(el) {
      const side = el.getAttribute('data-side');
      const idx = Number(el.getAttribute('data-idx'));
      if ((side !== 'query' && side !== 'key') || !Number.isInteger(idx)) return null;
      return { side, idx };
    }

    svg.addEventListener('mouseover', (e) => {
      const el = getTokEl(e.target);
      if (!el) return;
      const prevEl = getTokEl(e.relatedTarget);
      if (prevEl === el) return;
      const info = readTokInfo(el);
      if (!info) return;
      const key = `${info.side}:${info.idx}`;
      if (activeHoverKey === key) return;
      activeHoverKey = key;
      if (typeof cb.onHoverToken === 'function') {
        cb.onHoverToken(info.side, info.idx);
      }
    });

    svg.addEventListener('mouseout', (e) => {
      if (!svg.isConnected) return;
      const fromEl = getTokEl(e.target);
      if (!fromEl) return;
      const toEl = getTokEl(e.relatedTarget);
      if (toEl === fromEl || toEl) return;
      activeHoverKey = null;
      if (typeof cb.onLeaveToken === 'function') {
        cb.onLeaveToken();
      }
    });

    svg.addEventListener('mouseleave', () => {
      if (!svg.isConnected) return;
      if (activeHoverKey !== null) {
        activeHoverKey = null;
        if (typeof cb.onLeaveToken === 'function') {
          cb.onLeaveToken();
        }
      }
    });

    svg.addEventListener('click', (e) => {
      const el = getTokEl(e.target);
      if (!el) return;
      const info = readTokInfo(el);
      if (!info) return;
      if (typeof cb.onClickToken === 'function') {
        cb.onClickToken(info.side, info.idx);
      }
    });

    svg.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
      const el = getTokEl(e.target);
      if (!el) return;
      const info = readTokInfo(el);
      if (!info) return;
      e.preventDefault();
      if (typeof cb.onClickToken === 'function') {
        cb.onClickToken(info.side, info.idx);
      }
    });
  }

  function renderArcs(container, data, state, callbacks) {
    if (!container || !data || !data.sentence || !Array.isArray(data.sentence.tokens)) {
      return;
    }

    const tokens = data.sentence.tokens;
    const heads = Array.isArray(data.heads) ? data.heads : [];
    const n = tokens.length;

    if (n === 0 || heads.length === 0) {
      container.innerHTML = '';
      return;
    }

    const st = state || {};
    const hoverQuery = toValidIndex(st.hoverQuery, n);
    const baseQuery = toValidIndex(st.queryIndex, n);
    const activeQuery = hoverQuery !== null ? hoverQuery : (baseQuery !== null ? baseQuery : 0);

    const hoverKey = toValidIndex(st.hoverKey, n);
    const baseKey = toValidIndex(st.keyIndex, n);
    const activeKey = hoverKey !== null ? hoverKey : baseKey;

    const isMerged = st.activeHead === 'all' || st.activeHead === undefined || st.activeHead === null;
    const parsedHead = isMerged ? -1 : clamp(Number(st.activeHead) || 0, 0, heads.length - 1);
    const activeHeadIdx = isMerged ? 'all' : parsedHead;

    const isCausal = Boolean(
      st.causal !== undefined ? st.causal : (data.options && data.options.causal)
    );

    const isDark = st.theme === 'dark' || (
      st.theme === undefined &&
      typeof document !== 'undefined' &&
      document.documentElement &&
      document.documentElement.getAttribute('data-theme') === 'dark'
    );

    const palette = getPalette(isDark);
    const headColor = isMerged ? palette.mergedAccent : getHeadColor(heads[activeHeadIdx].head, isDark);

    const activeRow = isMerged
      ? ((data.avgWeights && data.avgWeights[activeQuery]) || new Array(n).fill(0))
      : ((heads[activeHeadIdx].weights && heads[activeHeadIdx].weights[activeQuery]) || new Array(n).fill(0));

    const storedEntropy = isMerged
      ? (data.avgEntropies && data.avgEntropies[activeQuery])
      : (heads[activeHeadIdx].entropies && heads[activeHeadIdx].entropies[activeQuery]);
    const entropy = Number.isFinite(storedEntropy) ? storedEntropy : computeEntropy(activeRow);

    const hasDelta = Boolean(
      st.showDelta !== false &&
      Array.isArray(st.pairDelta) &&
      st.pairDelta.length === n
    );
    const pairDelta = hasDelta ? st.pairDelta : null;
    const pairLabel = st.pairLabel || null;
    const locked = Boolean(st.locked);
    const activeStep = Number.isInteger(Number(st.activeStep)) ? Number(st.activeStep) : null;

    // Preserve keyboard focus across re-renders when user activates a token via Enter/Space
    let prevFocus = null;
    if (
      typeof document !== 'undefined' &&
      document.activeElement &&
      typeof container.contains === 'function' &&
      container.contains(document.activeElement) &&
      typeof document.activeElement.getAttribute === 'function'
    ) {
      const fSide = document.activeElement.getAttribute('data-side');
      const fIdx = document.activeElement.getAttribute('data-idx');
      if ((fSide === 'query' || fSide === 'key') && fIdx !== null) {
        prevFocus = { side: fSide, idx: fIdx };
      }
    }

    const layout = computeLayout(tokens, hasDelta);
    const idPrefix = getContainerId(container);

    const ctxInfo = {
      layout,
      tokens,
      heads,
      activeQuery,
      activeKey,
      activeRow,
      isCausal,
      isMerged,
      activeHeadIdx,
      headColor,
      entropy,
      locked,
      pairDelta,
      pairLabel,
      hasDelta,
      isDark,
      palette,
      idPrefix,
      activeStep
    };

    const summaryHtml = renderSummaryBar(ctxInfo);
    const legendHtml = renderLegendBar(ctxInfo);
    const curvesResult = isMerged ? renderMergedCurves(ctxInfo) : renderSingleCurves(ctxInfo);

    const svgAriaLabel = isMerged
      ? `多头注意力合并连线图，当前 Query 为 ${tokens[activeQuery].text}，共 ${n} 个 Token`
      : `${heads[activeHeadIdx].head.shortName} ${heads[activeHeadIdx].head.name} 注意力连线图，当前 Query 为 ${tokens[activeQuery].text}`;

    const svgMarkup =
      `<svg class="arcs-svg" xmlns="http://www.w3.org/2000/svg" ` +
        `viewBox="0 0 ${layout.svgW} ${layout.svgH}" ` +
        `style="width:100%;min-width:${layout.minDisplayW}px;height:auto;display:block;overflow:visible;" ` +
        `role="region" aria-label="${escapeHtml(svgAriaLabel)}" ` +
        `data-active-head="${activeHeadIdx}" data-active-query="${activeQuery}" ` +
        `data-causal="${isCausal ? '1' : '0'}" data-theme="${isDark ? 'dark' : 'light'}">` +
        renderDefs(idPrefix, palette, headColor) +
        renderRailChrome(layout, palette, idPrefix, activeStep) +
        curvesResult.curvesSvg +
        renderQueryCards(ctxInfo) +
        renderKeyCards(ctxInfo) +
        renderFloatingMidPill(curvesResult.midPill, palette, idPrefix) +
      `</svg>`;

    container.innerHTML =
      `<div class="arcs-panel${isDark ? ' is-dark' : ''}" data-active-step="${activeStep !== null ? activeStep : ''}">` +
        summaryHtml +
        legendHtml +
        `<div class="arcs-scroll">${svgMarkup}</div>` +
      `</div>`;

    const svgEl = typeof container.querySelector === 'function'
      ? container.querySelector('.arcs-svg')
      : null;

    if (svgEl) {
      bindSvgEvents(svgEl, callbacks);
      if (prevFocus && typeof svgEl.querySelector === 'function') {
        const match = svgEl.querySelector(`[data-side="${prevFocus.side}"][data-idx="${prevFocus.idx}"]`);
        if (match && typeof match.focus === 'function') {
          match.focus({ preventScroll: true });
        }
      }
    }
  }

  const AttentionArcs = { renderArcs };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AttentionArcs;
  }
  root.AttentionArcs = AttentionArcs;
})(typeof globalThis !== 'undefined' ? globalThis : window);
