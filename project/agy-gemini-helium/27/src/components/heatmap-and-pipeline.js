/**
 * Transformer Self-Attention Interactive Lab
 * Components: Attention Heatmap Matrix, Head Thumbnails, 6-Step Pipeline, Q/K/V Sandbox
 * Pure vanilla JavaScript, zero external dependencies.
 * Runs identically in Browser (<script>) and Node.js (CommonJS).
 */
(function (root) {
  'use strict';

  function getEngine() {
    if (root && root.AttentionEngine) return root.AttentionEngine;
    if (typeof require === 'function') {
      try {
        return require('../engine.js');
      } catch (_err) {
        return null;
      }
    }
    return null;
  }

  const FALLBACK_D_K = 4;
  const FALLBACK_SQRT_DK = 2;
  const FALLBACK_VALUE_LABELS = ['实体特征', '句法角色', '语境语义', '位置/修饰'];
  const FALLBACK_DIM_LABELS = [
    { key: 'animate', short: '有生', full: '有生/主体' },
    { key: 'object', short: '客体', full: '空间/客体' },
    { key: 'salience', short: '显著', full: '先行词显著度' },
    { key: 'predicate', short: '谓词', full: '动作/谓词' },
    { key: 'arg', short: '论元', full: '论元/修饰' },
    { key: 'topic', short: '语义', full: '全局主题' },
    { key: 'posCos', short: '位置C', full: '位置编码 cos(θ)' },
    { key: 'posSin', short: '位置S', full: '位置编码 sin(θ)' }
  ];

  // Crisp RGB tuples for alpha-blended heatmap tinting
  const HEAD_RGB = {
    light: [
      [59, 91, 219],  // Head 1 Indigo (#3B5BDB)
      [12, 166, 120], // Head 2 Emerald (#0CA678)
      [217, 119, 6],  // Head 3 Amber (#D97706)
      [194, 37, 92]   // Head 4 Rose (#C2255C)
    ],
    dark: [
      [76, 110, 245], // Luminous Indigo
      [12, 166, 120], // Emerald
      [217, 119, 6],  // Amber
      [204, 48, 102]  // Luminous Rose
    ]
  };

  const AVG_RGB = {
    light: [95, 61, 196],  // Indigo-violet (--head-avg)
    dark: [132, 94, 247]
  };

  const AVG_HEX = {
    light: '#5F3DC4',
    dark: '#9775FA'
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clampInt(val, min, max, fallback) {
    if (max < min) return min;
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    const rounded = Math.trunc(num);
    if (rounded < min) return min;
    if (rounded > max) return max;
    return rounded;
  }

  function isDarkTheme(state) {
    if (state && state.theme === 'dark') return true;
    if (state && state.theme === 'light') return false;
    if (typeof document !== 'undefined' && document.documentElement) {
      const rootTheme = document.documentElement.getAttribute('data-theme');
      if (rootTheme === 'dark') return true;
      if (rootTheme === 'light') return false;
      if (document.body) {
        const bodyTheme = document.body.getAttribute('data-theme');
        if (bodyTheme === 'dark') return true;
        if (bodyTheme === 'light') return false;
      }
    }
    return false;
  }

  function getHeadRgb(activeHead, dark) {
    const mode = dark ? 'dark' : 'light';
    if (activeHead === 'all') return AVG_RGB[mode];
    const idx = clampInt(activeHead, 0, HEAD_RGB[mode].length - 1, 0);
    return HEAD_RGB[mode][idx];
  }

  function getHeadColor(headDef, activeHead, dark) {
    if (activeHead === 'all') return dark ? AVG_HEX.dark : AVG_HEX.light;
    if (!headDef) return dark ? AVG_HEX.dark : AVG_HEX.light;
    return dark ? (headDef.colorDark || headDef.color) : headDef.color;
  }

  function computeTintAlpha(weight, dark) {
    if (!Number.isFinite(weight) || weight <= 0.0005) return 0;
    const base = dark ? 0.04 : 0.03;
    const span = dark ? 0.90 : 0.94;
    return Math.min(0.97, base + Math.pow(Math.min(1, weight), 0.80) * span);
  }

  function safeFmtPct(engine, weight, decimals) {
    if (engine && typeof engine.formatPct === 'function') {
      return engine.formatPct(weight, decimals);
    }
    if (weight === 0) return '0%';
    const pct = weight * 100;
    if ((decimals || 0) === 0) {
      if (pct > 0 && pct < 0.5) return '<1%';
      return `${Math.round(pct)}%`;
    }
    return `${pct.toFixed(decimals)}%`;
  }

  function safeFmtNum(engine, val, decimals) {
    if (engine && typeof engine.formatNum === 'function') {
      return engine.formatNum(val, decimals);
    }
    if (val === -Infinity) return '-∞';
    if (!Number.isFinite(val)) return String(val);
    const clean = Math.abs(val) < 1e-10 ? 0 : val;
    return clean.toFixed(decimals == null ? 2 : decimals);
  }

  function fmtSigned(engine, val, decimals) {
    const str = safeFmtNum(engine, val, decimals == null ? 2 : decimals);
    if (str === '-∞' || str.startsWith('-') || Number(str) === 0) return str;
    return `+${str}`;
  }

  function getRoleLabel(engine, role) {
    const meta = engine && engine.ROLE_META ? engine.ROLE_META : null;
    if (meta && role && meta[role]) return meta[role].label;
    return '词元';
  }

  function getEntropyLabel(entropy, unmaskedCount) {
    if (unmaskedCount <= 1) return '单可选词';
    const maxH = Math.log(unmaskedCount);
    const ratio = maxH > 0 ? entropy / maxH : 0;
    if (ratio < 0.35) return '尖锐聚焦';
    if (ratio < 0.62) return '适度集中';
    if (ratio < 0.82) return '较为分散';
    return '近似均匀';
  }

  function resolveHeadContext(data, state) {
    const heads = (data && data.heads) || [];
    const tokens = (data && data.sentence && data.sentence.tokens) || [];
    const n = tokens.length;
    const isAll = !state || state.activeHead === 'all';
    const sandboxHeadIdx = clampInt(
      isAll ? (state && state.sandboxHead != null ? state.sandboxHead : 0) : state.activeHead,
      0,
      Math.max(0, heads.length - 1),
      0
    );
    const rawQuery = state && state.queryIndex != null ? state.queryIndex : (state && state.activeQuery);
    const rawKey = state && state.keyIndex != null ? state.keyIndex : (state && state.activeKey);
    const activeQuery = clampInt(rawQuery, 0, Math.max(0, n - 1), 0);
    const activeKey = clampInt(rawKey, 0, Math.max(0, n - 1), 0);
    const causal = state && state.causal !== undefined
      ? Boolean(state.causal)
      : Boolean(data && data.options && data.options.causal);
    return {
      heads,
      tokens,
      n,
      isAll,
      sandboxHeadIdx,
      headRes: heads[sandboxHeadIdx] || null,
      activeQuery,
      activeKey,
      causal
    };
  }

  function renderDivergingBarsHtml(values, labels, engine, opts) {
    const options = opts || {};
    const decimals = options.decimals == null ? 2 : options.decimals;
    const accent = options.accent || '#3B5BDB';
    const negColor = options.negColor || '#E03131';
    let maxAbs = options.maxAbs || 0;
    if (!maxAbs) {
      maxAbs = options.minScale || 1.0;
      for (let i = 0; i < values.length; i++) {
        const a = Math.abs(values[i] || 0);
        if (a > maxAbs) maxAbs = a;
      }
    }

    const rows = new Array(values.length);
    for (let i = 0; i < values.length; i++) {
      const val = Number.isFinite(values[i]) ? values[i] : 0;
      const pct = Math.min(50, (Math.abs(val) / maxAbs) * 50);
      const isPos = val >= 0;
      const lblObj = labels && labels[i];
      const shortLbl = typeof lblObj === 'string' ? lblObj : (lblObj ? lblObj.short : `d${i}`);
      const fullLbl = typeof lblObj === 'string' ? lblObj : (lblObj ? lblObj.full : shortLbl);
      const barStyle = isPos
        ? `left:50%;width:${pct.toFixed(1)}%;background:${accent};`
        : `right:50%;width:${pct.toFixed(1)}%;background:${negColor};`;

      rows[i] =
        `<div class="vec-row" title="${escapeHtml(fullLbl)}: ${fmtSigned(engine, val, decimals)}">` +
          `<span class="vec-label">${escapeHtml(shortLbl)}</span>` +
          `<div class="vec-track">` +
            `<span class="vec-zero" aria-hidden="true"></span>` +
            `<span class="vec-bar ${isPos ? 'is-pos' : 'is-neg'}" style="${barStyle}"></span>` +
          `</div>` +
          `<span class="vec-num${Math.abs(val) < 0.005 ? ' is-zero' : isPos ? ' is-pos' : ' is-neg'}">${fmtSigned(engine, val, decimals)}</span>` +
        `</div>`;
    }
    return `<div class="vec-bars">${rows.join('')}</div>`;
  }

  /* --------------------------------------------------------------------------
   * 1. Heatmap Matrix
   * -------------------------------------------------------------------------- */
  function bindHeatmapEvents(container) {
    if (!container || !container.dataset || container.dataset.hmBound === '1') return;
    container.dataset.hmBound = '1';

    container.addEventListener('mouseover', (e) => {
      const cell = e.target && e.target.closest ? e.target.closest('.hm-cell') : null;
      if (!cell || !container.contains(cell)) return;
      const q = Number(cell.dataset.q);
      const k = Number(cell.dataset.k);
      const key = `${q}:${k}`;
      if (container._hmLastCell === key) return;
      container._hmLastCell = key;
      const cb = container._hmCb;
      if (cb && typeof cb.onHoverCell === 'function') {
        cb.onHoverCell(q, k);
      }
    });

    container.addEventListener('mouseleave', () => {
      container._hmLastCell = null;
      const cb = container._hmCb;
      if (cb && typeof cb.onLeaveCell === 'function') {
        cb.onLeaveCell();
      }
    });

    container.addEventListener('click', (e) => {
      const cell = e.target && e.target.closest ? e.target.closest('.hm-cell') : null;
      if (!cell || !container.contains(cell)) return;
      const q = Number(cell.dataset.q);
      const k = Number(cell.dataset.k);
      const cb = container._hmCb;
      if (cb && typeof cb.onClickCell === 'function') {
        cb.onClickCell(q, k);
      }
    });
  }

  function renderHeatmap(container, data, state, callbacks) {
    if (!container || !data || !data.sentence) return;
    const engine = getEngine();
    const ctx = resolveHeadContext(data, state);
    const { heads, tokens, n, isAll, headRes, activeQuery, activeKey, causal } = ctx;
    if (n === 0) {
      container.innerHTML = '';
      return;
    }

    container._hmCb = callbacks || {};
    bindHeatmapEvents(container);

    const dark = isDarkTheme(state);
    const activeHead = isAll ? 'all' : ctx.sandboxHeadIdx;
    const [r, g, b] = getHeadRgb(activeHead, dark);
    const weights = isAll ? data.avgWeights : (headRes ? headRes.weights : data.avgWeights);
    const entropies = isAll ? data.avgEntropies : (headRes ? headRes.entropies : data.avgEntropies);
    const headName = isAll
      ? '4 头平均'
      : `${headRes.head.shortName} · ${headRes.head.name}`;
    const accentHex = getHeadColor(headRes ? headRes.head : null, activeHead, dark);

    const parts = [];
    parts.push(`<div class="heatmap-scroll">`);
    parts.push(
      `<div class="hm-grid" role="grid" aria-label="注意力权重热力图（${escapeHtml(headName)}）" ` +
      `style="grid-template-columns: max-content repeat(${n}, minmax(30px, 1fr));">`
    );

    // Corner cell: Q \ K
    parts.push(
      `<div class="hm-corner" role="presentation" title="行: Query（查询词），列: Key（被关注词）">` +
        `Q \\ K` +
      `</div>`
    );

    // Top column labels (Key)
    for (let j = 0; j < n; j++) {
      const tokK = tokens[j];
      const escK = escapeHtml(tokK.text);
      const roleK = escapeHtml(getRoleLabel(engine, tokK.role));
      const isColActive = j === activeKey;
      parts.push(
        `<div class="hm-col-label${isColActive ? ' is-active' : ''}" data-k="${j}" ` +
        `title="Key #${j}「${escK}」· ${roleK}">` +
          `<span>${escK}</span>` +
        `</div>`
      );
    }

    // Matrix rows
    for (let i = 0; i < n; i++) {
      const tokQ = tokens[i];
      const escQ = escapeHtml(tokQ.text);
      const roleQ = escapeHtml(getRoleLabel(engine, tokQ.role));
      const isRowActive = i === activeQuery;

      parts.push(
        `<div class="hm-row-label${isRowActive ? ' is-active' : ''}" data-q="${i}" ` +
        `title="Query #${i}「${escQ}」· ${roleQ}">` +
          `<span class="hm-idx">${i}</span>` +
          `<span class="hm-tok">${escQ}</span>` +
        `</div>`
      );

      for (let j = 0; j < n; j++) {
        const tokK = tokens[j];
        const escK = escapeHtml(tokK.text);
        const masked = causal && j > i;
        const w = (weights[i] && Number.isFinite(weights[i][j])) ? weights[i][j] : 0;
        const isCellActive = i === activeQuery && j === activeKey;

        const cls = ['hm-cell'];
        if (masked) cls.push('is-masked');
        if (isRowActive) cls.push('is-row-hl');
        if (j === activeKey) cls.push('is-col-hl');
        if (isCellActive) cls.push('is-active');
        if (!masked && w >= 0.46) cls.push('is-high');

        let titleText;
        let styleAttr = '';
        let cellText = '';
        let ariaText;

        if (masked) {
          cellText = '-∞';
          titleText = `Query「${tokQ.text}」→ Key「${tokK.text}」：未来词被因果掩码遮蔽 (-∞ → 0%)`;
          ariaText = `Query ${tokQ.text} 到 Key ${tokK.text}：被因果掩码遮蔽`;
        } else {
          const pctInt = Math.round(w * 100);
          cellText = pctInt >= 1 ? String(pctInt) : '';
          const alpha = computeTintAlpha(w, dark);
          const textColor = w >= 0.46
            ? '#ffffff'
            : (dark ? (w >= 0.20 ? 'var(--ink, #f1f5f9)' : 'var(--ink-secondary, #cbd5e1)') : 'var(--ink, #1e293b)');
          styleAttr =
            `background-color:rgba(${r},${g},${b},${alpha.toFixed(3)});` +
            `color:${textColor};` +
            (w >= 0.46 ? 'text-shadow:0 1px 2px rgba(15,23,42,0.28);' : '');

          const pct1 = safeFmtPct(engine, w, 1);
          if (isAll) {
            const perHead = heads
              .map((hRes, hIdx) => `H${hIdx + 1} ${safeFmtPct(engine, hRes.weights[i][j], 0)}`)
              .join(' / ');
            titleText = `Query「${tokQ.text}」→ Key「${tokK.text}」：4 头平均 ${pct1}（${perHead}）`;
          } else {
            const raw = headRes.rawScores[i][j];
            const scaled = headRes.scaledScores[i][j];
            titleText =
              `Query「${tokQ.text}」→ Key「${tokK.text}」：权重 ${pct1}` +
              ` · 原始点积 ${safeFmtNum(engine, raw, 2)}` +
              ` · 缩放后 ${safeFmtNum(engine, scaled, 2)}`;
          }
          ariaText = `Query ${tokQ.text} 到 Key ${tokK.text}：注意力权重 ${pct1}`;
        }

        parts.push(
          `<button type="button" class="${cls.join(' ')}" ` +
          `data-q="${i}" data-k="${j}" ` +
          `data-weight="${w.toFixed(4)}" data-masked="${masked ? 'true' : 'false'}" ` +
          `${styleAttr ? `style="${styleAttr}" ` : ''}` +
          `title="${escapeHtml(titleText)}" aria-label="${escapeHtml(ariaText)}">${cellText}</button>`
        );
      }
    }

    parts.push(`</div>`); // .hm-grid
    parts.push(`</div>`); // .heatmap-scroll

    // Legend bar
    const activeQTok = tokens[activeQuery];
    const activeEnt = entropies && Number.isFinite(entropies[activeQuery]) ? entropies[activeQuery] : 0;
    const gradBg =
      `linear-gradient(90deg, rgba(${r},${g},${b},${dark ? '0.04' : '0.03'}) 0%, ` +
      `rgba(${r},${g},${b},0.50) 50%, rgba(${r},${g},${b},0.96) 100%)`;

    parts.push(
      `<div class="hm-legend">` +
        `<div class="hm-legend-scale">` +
          `<span class="hm-legend-dot" style="background:${accentHex};"></span>` +
          `<span class="hm-legend-name">${escapeHtml(headName)}</span>` +
          `<span class="hm-legend-tick">0%</span>` +
          `<span class="hm-legend-bar" style="background:${gradBg};" aria-hidden="true"></span>` +
          `<span class="hm-legend-tick">100%</span>` +
          (causal
            ? `<span class="hm-legend-mask"><span class="hm-mask-swatch" aria-hidden="true">-∞</span>掩码 → 0%</span>`
            : '') +
        `</div>` +
        `<div class="hm-legend-stat">` +
          `Q<sub>${activeQuery}</sub>「${escapeHtml(activeQTok.text)}」` +
          ` · 熵 H = <strong>${safeFmtNum(engine, activeEnt, 2)}</strong> nat · 行和 = 100%` +
        `</div>` +
      `</div>`
    );

    container.innerHTML = parts.join('');
    container._hmLastCell = null;
  }

  /* --------------------------------------------------------------------------
   * 2. Head Thumbnails
   * -------------------------------------------------------------------------- */
  function bindHeadThumbEvents(container) {
    if (!container || !container.dataset || container.dataset.htBound === '1') return;
    container.dataset.htBound = '1';

    container.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.head-thumb') : null;
      if (!btn || !container.contains(btn)) return;
      const headId = Number(btn.dataset.head);
      const cb = container._htCb;
      if (cb && typeof cb.onSelectHead === 'function') {
        cb.onSelectHead(headId);
      }
    });
  }

  function renderHeadThumbnails(container, data, state, callbacks) {
    if (!container || !data || !data.heads || !data.sentence) return;
    const engine = getEngine();
    const ctx = resolveHeadContext(data, state);
    const { heads, tokens, n, activeQuery, causal } = ctx;
    if (n === 0) {
      container.innerHTML = '';
      return;
    }

    container._htCb = callbacks || {};
    bindHeadThumbEvents(container);

    const dark = isDarkTheme(state);
    const maskFill = dark ? 'rgba(148,163,184,0.16)' : 'rgba(100,116,139,0.14)';
    const bgFill = dark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.025)';
    const activeHeadRaw = state ? state.activeHead : 0;

    const cards = heads.map((hRes, hIdx) => {
      const hd = hRes.head;
      const [r, g, b] = getHeadRgb(hIdx, dark);
      const accentHex = getHeadColor(hd, hIdx, dark);
      const isActive = activeHeadRaw === hIdx;

      const rects = [];
      rects.push(`<rect x="0" y="0" width="${n}" height="${n}" fill="${bgFill}" />`);
      for (let i = 0; i < n; i++) {
        const row = hRes.weights[i];
        for (let j = 0; j < n; j++) {
          if (causal && j > i) {
            rects.push(`<rect x="${j}" y="${i}" width="1" height="1" class="ht-cell-mask" fill="${maskFill}" />`);
          } else {
            const w = row[j] || 0;
            if (w > 0.002) {
              const alpha = Math.min(0.96, 0.06 + Math.pow(w, 0.78) * 0.90);
              rects.push(
                `<rect x="${j}" y="${i}" width="1" height="1" fill="rgba(${r},${g},${b},${alpha.toFixed(3)})" />`
              );
            }
          }
        }
      }
      // Active query row highlight outline
      rects.push(
        `<rect x="0.06" y="${activeQuery + 0.06}" width="${Math.max(0.1, n - 0.12)}" height="0.88" ` +
        `fill="none" stroke="${accentHex}" stroke-width="0.16" opacity="0.9" rx="0.08" />`
      );

      // Find Top-1 target word for activeQuery
      const qRow = hRes.weights[activeQuery] || [];
      let bestJ = -1;
      let bestW = -1;
      for (let j = 0; j < n; j++) {
        if (causal && j > activeQuery) continue;
        if (qRow[j] > bestW) {
          bestW = qRow[j];
          bestJ = j;
        }
      }
      const targetTok = bestJ >= 0 ? tokens[bestJ].text : '-';
      const targetPct = bestJ >= 0 ? safeFmtPct(engine, bestW, 0) : '0%';

      return (
        `<button type="button" class="head-thumb${isActive ? ' is-active' : ''}" ` +
        `data-head="${hIdx}" aria-pressed="${isActive ? 'true' : 'false'}" ` +
        `style="--head-accent:${accentHex};" ` +
        `title="${escapeHtml(hd.shortName)} ${escapeHtml(hd.name)}（${escapeHtml(hd.enName)}）：${escapeHtml(hd.desc)}">` +
          `<div class="head-thumb-header">` +
            `<span class="head-dot" style="background:${accentHex};"></span>` +
            `<span class="head-thumb-id">${escapeHtml(hd.shortName)}</span>` +
            `<span class="head-thumb-name">${escapeHtml(hd.name)}</span>` +
          `</div>` +
          `<svg class="head-thumb-svg" viewBox="0 0 ${n} ${n}" preserveAspectRatio="xMidYMid meet" ` +
            `role="img" aria-label="${escapeHtml(hd.shortName)} ${escapeHtml(hd.name)} 注意力缩略矩阵">` +
            rects.join('') +
          `</svg>` +
          `<div class="head-thumb-footer">` +
            `<span class="head-thumb-arrow" aria-hidden="true">→</span>` +
            `<span class="head-thumb-target">${escapeHtml(targetTok)}</span>` +
            `<span class="head-thumb-pct" style="color:${accentHex};">${targetPct}</span>` +
          `</div>` +
        `</button>`
      );
    });

    container.innerHTML = `<div class="head-thumbs-grid">${cards.join('')}</div>`;
  }

  /* --------------------------------------------------------------------------
   * 3. 6-Step Interactive Pipeline
   * -------------------------------------------------------------------------- */
  function bindPipelineEvents(container) {
    if (!container || !container.dataset || container.dataset.pipeBound === '1') return;
    container.dataset.pipeBound = '1';

    container.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.pipe-step') : null;
      if (!btn || !container.contains(btn)) return;
      const step = Number(btn.dataset.step);
      const cb = container._pipeCb;
      if (cb && typeof cb.onSelectStep === 'function') {
        cb.onSelectStep(step);
      }
    });
  }

  function renderPipeline(container, data, state, callbacks) {
    if (!container || !data || !data.sentence) return;
    const engine = getEngine();
    const ctx = resolveHeadContext(data, state);
    const { tokens, n, isAll, sandboxHeadIdx, headRes, activeQuery, activeKey, causal } = ctx;
    if (n === 0 || !headRes) {
      container.innerHTML = '';
      return;
    }

    container._pipeCb = callbacks || {};
    bindPipelineEvents(container);

    const dK = data.dK || (engine && engine.D_K) || FALLBACK_D_K;
    const activeStep = state && state.activeStep != null ? Number(state.activeStep) : 0;
    const tokQ = tokens[activeQuery];
    const isMasked = causal && activeKey > activeQuery;
    const raw = headRes.rawScores[activeQuery][activeKey];
    const divisor = headRes.divisor;
    const weight = headRes.weights[activeQuery][activeKey];
    const headTag = isAll ? ` (H${sandboxHeadIdx + 1})` : '';

    const steps = [
      {
        num: 1,
        title: 'Tokenization',
        sub: '分词与 ID',
        live: `"${tokQ.text}" → #${tokQ.id}`,
        tip: '点击高亮下方 Step 1：分词结果、词性角色与词表 ID'
      },
      {
        num: 2,
        title: 'Embedding',
        sub: tokQ.ctx ? 'E + PE + C' : 'E + PE (+ C)',
        live: 'ℝ⁸ 向量',
        tip: '点击高亮下方 Step 2：词嵌入 E、位置编码 PE 与语境残差 C'
      },
      {
        num: 3,
        title: '生成 Q / K / V',
        sub: 'X·W_Q, W_K, W_V',
        live: `dₖ = ${dK} 维${headTag}`,
        tip: '点击高亮下方 Step 3：线性投影生成的 Q、K、V 向量'
      },
      {
        num: 4,
        title: '点积与缩放',
        sub: 'QKᵀ / (√dₖ·T)',
        live: isMasked ? '-∞ 掩码' : `${safeFmtNum(engine, raw, 2)} / ${safeFmtNum(engine, divisor, 2)}`,
        tip: '点击高亮下方 Step 4：逐元素乘积求和、缩放因子与因果掩码'
      },
      {
        num: 5,
        title: 'Softmax 归一化',
        sub: 'exp(s) / Σ exp',
        live: isMasked ? '0.0% (遮蔽)' : safeFmtPct(engine, weight, 1),
        tip: '点击高亮下方 Step 5：数值稳定 Softmax 分布与信息熵'
      },
      {
        num: 6,
        title: '加权求和输出',
        sub: 'Σ αᵢⱼ · Vⱼ',
        liveHtml: `z<sub>${activeQuery}</sub> ∈ ℝ⁴`,
        live: `z${activeQuery} ∈ ℝ⁴`,
        tip: '点击高亮下方 Step 6：按权重汇总所有 V 向量得到上下文输出'
      }
    ];

    const chevron =
      `<span class="pipe-arrow" aria-hidden="true">` +
        `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" ` +
        `stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">` +
          `<path d="M6 3.5L10.5 8L6 12.5" />` +
        `</svg>` +
      `</span>`;

    const items = [];
    for (let i = 0; i < steps.length; i++) {
      const st = steps[i];
      const isActive = activeStep === st.num;
      if (i > 0) items.push(chevron);
      items.push(
        `<button type="button" class="pipe-step${isActive ? ' is-active' : ''}" ` +
        `data-step="${st.num}" aria-pressed="${isActive ? 'true' : 'false'}" ` +
        `title="${escapeHtml(st.tip)}">` +
          `<div class="pipe-step-top">` +
            `<span class="pipe-num">${st.num}</span>` +
            `<span class="pipe-title">${escapeHtml(st.title)}</span>` +
          `</div>` +
          `<span class="pipe-sub">${escapeHtml(st.sub)}</span>` +
          `<span class="pipe-live">${st.liveHtml ? st.liveHtml : escapeHtml(st.live)}</span>` +
        `</button>`
      );
    }

    container.innerHTML = `<div class="pipeline-track" role="navigation" aria-label="自注意力 6 步计算流程">${items.join('')}</div>`;
  }

  /* --------------------------------------------------------------------------
   * 4. Q / K / V Step-by-Step Numerical Sandbox
   * -------------------------------------------------------------------------- */
  function bindSandboxEvents(container) {
    if (!container || !container.dataset || container.dataset.sbBound === '1') return;
    container.dataset.sbBound = '1';

    container.addEventListener('click', (e) => {
      const pill = e.target && e.target.closest ? e.target.closest('.sandbox-head-pill') : null;
      if (!pill || !container.contains(pill)) return;
      const headId = Number(pill.dataset.sandboxHead);
      const cb = container._sbCb;
      if (cb && typeof cb.onSelectSandboxHead === 'function') {
        cb.onSelectSandboxHead(headId);
      }
    });
  }

  function renderSandbox(container, data, state, callbacks) {
    if (!container || !data || !data.sentence) return;
    const engine = getEngine();
    const ctx = resolveHeadContext(data, state);
    const { heads, tokens, n, isAll, sandboxHeadIdx, headRes, activeQuery, activeKey } = ctx;
    if (n === 0 || !headRes) {
      container.innerHTML = '';
      return;
    }
    const causal = Boolean(headRes.causal);

    container._sbCb = callbacks || {};
    bindSandboxEvents(container);

    const dark = isDarkTheme(state);
    const hd = headRes.head;
    const accentHex = getHeadColor(hd, sandboxHeadIdx, dark);
    const dimLabels = (engine && engine.DIM_LABELS) || FALLBACK_DIM_LABELS;
    const valueLabels = (engine && engine.VALUE_LABELS) || FALLBACK_VALUE_LABELS;
    const dK = data.dK || (engine && engine.D_K) || FALLBACK_D_K;
    const sqrtDk = data.sqrtDk || (engine && engine.SQRT_DK) || FALLBACK_SQRT_DK;
    const activeStep = state && state.activeStep != null ? Number(state.activeStep) : 0;

    const q = activeQuery;
    const k = activeKey;
    const tokQ = tokens[q];
    const tokK = tokens[k];
    const roleQ = getRoleLabel(engine, tokQ.role);
    const roleK = getRoleLabel(engine, tokK.role);

    const E_q = headRes.embeddings[q];
    const PE_q = headRes.posVectors[q];
    const C_q = headRes.ctxVectors[q];
    const X_q = headRes.inputs[q];
    const Q_q = headRes.Q[q];
    const K_k = headRes.K[k];
    const V_k = headRes.V[k];
    const raw = headRes.rawScores[q][k];
    const scaled = headRes.scaledScores[q][k];
    const maskedVal = headRes.maskedScores[q][k];
    const isMasked = Boolean(headRes.causal && k > q);
    const w = headRes.weights[q][k];
    const rowWeights = headRes.weights[q];
    const rowExp = headRes.expDetails[q];
    const entropy = headRes.entropies[q];
    const outVec = headRes.outputs[q];
    const divisor = headRes.divisor;
    const temp = headRes.temperature;
    const useScaling = headRes.scaleBase > 1.01;
    const hasCtxQ = Boolean(tokQ.ctx);
    const hasCtxK = Boolean(tokK.ctx);

    const spot = (stepNum) => (activeStep === stepNum ? ' spotlight' : '');

    // Header + optional sandbox head selector pills when in 'all' mode
    let headPillsHtml = '';
    if (isAll) {
      const pills = heads.map((hObj, idx) => {
        const pAccent = getHeadColor(hObj.head, idx, dark);
        const sel = idx === sandboxHeadIdx;
        return (
          `<button type="button" class="sandbox-head-pill${sel ? ' is-active' : ''}" ` +
          `data-sandbox-head="${idx}" aria-pressed="${sel ? 'true' : 'false'}" ` +
          `style="--pill-accent:${pAccent};" title="${escapeHtml(hObj.head.name)}">` +
            `<span class="head-dot" style="background:${pAccent};"></span>` +
            `H${idx + 1}` +
          `</button>`
        );
      });
      headPillsHtml =
        `<div class="sandbox-head-pills" role="group" aria-label="选择沙盘分解的注意力头">` +
          `<span class="sandbox-pills-label">合并模式 · 分解头:</span>` +
          pills.join('') +
        `</div>`;
    }

    const headerHtml =
      `<div class="sandbox-header" style="--sb-accent:${accentHex};">` +
        `<div class="sandbox-pair">` +
          `<span class="sandbox-badge" style="background:${accentHex};">${escapeHtml(hd.shortName)} · ${escapeHtml(hd.name)}</span>` +
          `<div class="sandbox-pair-title">` +
            `<strong>Q<sub>${q}</sub>「${escapeHtml(tokQ.text)}」</strong>` +
            `<span class="sandbox-pair-op" aria-hidden="true">→</span>` +
            `<strong>K<sub>${k}</sub>「${escapeHtml(tokK.text)}」</strong>` +
          `</div>` +
        `</div>` +
        `<div class="sandbox-header-right">` +
          headPillsHtml +
          `<span class="sandbox-scale-pill">` +
            `${useScaling ? `√${dK} × T` : '无缩放 1 × T'} = <strong>${safeFmtNum(engine, divisor, 2)}</strong>` +
          `</span>` +
        `</div>` +
      `</div>`;

    // Step 1 Zone: Tokenization & IDs
    const isCustom = data.sentence.id === 'custom';
    const step1Html =
      `<section class="step-zone${spot(1)}" data-step-zone="1">` +
        `<div class="step-zone-head">` +
          `<span class="step-badge">Step 1</span>` +
          `<h4 class="step-zone-title">Tokenization 分词与词表 ID</h4>` +
          `<span class="step-zone-note">${isCustom ? '启发式自动分词 · FNV 哈希词 ID' : '预设教学分词 · 词表编号'}</span>` +
        `</div>` +
        `<div class="tok-pair-cards">` +
          `<div class="tok-info-card">` +
            `<span class="tok-card-role-tag">Query · Q<sub>${q}</sub></span>` +
            `<div class="tok-card-main">` +
              `<span class="tok-card-text">${escapeHtml(tokQ.text)}</span>` +
              `<span class="tok-card-id">#${escapeHtml(tokQ.id)}</span>` +
            `</div>` +
            `<div class="tok-card-meta">位置 pos = ${q} · ${escapeHtml(roleQ)}</div>` +
          `</div>` +
          `<div class="tok-info-card">` +
            `<span class="tok-card-role-tag">Key / Value · K<sub>${k}</sub>, V<sub>${k}</sub></span>` +
            `<div class="tok-card-main">` +
              `<span class="tok-card-text">${escapeHtml(tokK.text)}</span>` +
              `<span class="tok-card-id">#${escapeHtml(tokK.id)}</span>` +
            `</div>` +
            `<div class="tok-card-meta">位置 pos = ${k} · ${escapeHtml(roleK)}</div>` +
          `</div>` +
        `</div>` +
      `</section>`;

    // Step 2 Zone: Embedding + PE (+ C)
    const ctxCalloutHtml = hasCtxQ
      ? `<div class="ctx-callout">` +
          `<strong>语境残差透明说明（C<sub>${q}</sub>）：</strong>` +
          `「${escapeHtml(tokQ.text)}」叠加了来自前一层（Layer 1）的上下文残差向量：${escapeHtml(tokQ.ctxReason || '语境消歧线索')}。` +
          `因此即使词表静态嵌入 E<sub>${q}</sub> 完全相同，句尾词改变（如 tired vs wide）也会改写 X<sub>${q}</sub> 与 Query 方向，真实翻转后续注意力分布。` +
        `</div>`
      : (hasCtxK
        ? `<div class="ctx-callout is-subtle">` +
            `说明：当前 Key 词「${escapeHtml(tokK.text)}」同样携带前层语境残差 C<sub>${k}</sub>（${escapeHtml(tokK.ctxReason || '语境消歧线索')}）。` +
          `</div>`
        : '');

    const embHeadCells = dimLabels
      .map((d) => `<th title="${escapeHtml(d.full)}">${escapeHtml(d.short)}</th>`)
      .join('');

    const fmtRow = (arr, rowClass, labelHtml) =>
      `<tr class="${rowClass}">` +
        `<th>${labelHtml}</th>` +
        arr.map((v) => {
          const cls = Math.abs(v) < 0.005 ? 'is-zero' : (v > 0 ? 'is-pos' : 'is-neg');
          return `<td class="${cls}">${safeFmtNum(engine, v, 2)}</td>`;
        }).join('') +
      `</tr>`;

    const embRows = [
      fmtRow(E_q, 'emb-row-e', `E<sub>${q}</sub> <small>词嵌入</small>`),
      fmtRow(PE_q, 'emb-row-pe', `PE<sub>${q}</sub> <small>位置</small>`)
    ];
    if (hasCtxQ) {
      embRows.push(fmtRow(C_q, 'emb-row-ctx', `C<sub>${q}</sub> <small>语境残差</small>`));
    }
    embRows.push(fmtRow(X_q, 'emb-row-x', `X<sub>${q}</sub> <small>输入和</small>`));

    const step2Html =
      `<section class="step-zone${spot(2)}" data-step-zone="2">` +
        `<div class="step-zone-head">` +
          `<span class="step-badge">Step 2</span>` +
          `<h4 class="step-zone-title">Embedding 输入表示：X<sub>${q}</sub> = E<sub>${q}</sub> + PE<sub>${q}</sub>${hasCtxQ ? ` + C<sub>${q}</sub>` : ''}</h4>` +
          `<span class="step-zone-note">d<sub>model</sub> = ${data.dModel || X_q.length} 维（${escapeHtml(tokQ.text)}）</span>` +
        `</div>` +
        ctxCalloutHtml +
        `<div class="emb-table-wrap">` +
          `<table class="emb-table">` +
            `<thead><tr><th>向量</th>${embHeadCells}</tr></thead>` +
            `<tbody>${embRows.join('')}</tbody>` +
          `</table>` +
        `</div>` +
        `<div class="emb-bar-caption">最终输入向量 X<sub>${q}</sub> 分量分布（pos = ${q}）</div>` +
        renderDivergingBarsHtml(X_q, dimLabels, engine, { accent: accentHex, decimals: 2, minScale: 1.2 }) +
      `</section>`;

    // Step 3 Zone: Q, K, V projections + collapsible W_Q (8x4)
    const qLabels = ['q₀', 'q₁', 'q₂', 'q₃'];
    const kLabels = ['k₀', 'k₁', 'k₂', 'k₃'];
    let qkvMax = 1.2;
    for (let i = 0; i < dK; i++) {
      qkvMax = Math.max(qkvMax, Math.abs(Q_q[i] || 0), Math.abs(K_k[i] || 0), Math.abs(V_k[i] || 0));
    }

    const wqRows = hd.WQ.map((row, dIdx) => {
      const dim = dimLabels[dIdx] || { short: `d${dIdx}`, full: `dim ${dIdx}` };
      const xVal = X_q[dIdx] || 0;
      return (
        `<tr>` +
          `<th title="${escapeHtml(dim.full)}">${escapeHtml(dim.short)}</th>` +
          `<td class="wq-x">${safeFmtNum(engine, xVal, 2)}</td>` +
          row.map((wVal) => `<td class="${Math.abs(wVal) < 0.005 ? 'is-zero' : wVal > 0 ? 'is-pos' : 'is-neg'}">${safeFmtNum(engine, wVal, 2)}</td>`).join('') +
        `</tr>`
      );
    }).join('');

    const wqResultRow =
      `<tr class="wq-result">` +
        `<th colspan="2">X<sub>${q}</sub> · W<sub>Q</sub> = Q<sub>${q}</sub></th>` +
        Q_q.map((v) => `<td>${safeFmtNum(engine, v, 2)}</td>`).join('') +
      `</tr>`;

    const step3Html =
      `<section class="step-zone${spot(3)}" data-step-zone="3">` +
        `<div class="step-zone-head">` +
          `<span class="step-badge">Step 3</span>` +
          `<h4 class="step-zone-title">线性投影生成 Q / K / V（${escapeHtml(hd.shortName)}）</h4>` +
          `<span class="step-zone-note">[1×8] · [8×4] → [1×4] · 统一量纲 ±${safeFmtNum(engine, qkvMax, 2)}</span>` +
        `</div>` +
        `<div class="qkv-grid">` +
          `<div class="qkv-card">` +
            `<div class="qkv-card-title">Q<sub>${q}</sub> = X<sub>${q}</sub>·W<sub>Q</sub> <small>「${escapeHtml(tokQ.text)}」</small></div>` +
            renderDivergingBarsHtml(Q_q, qLabels, engine, { accent: accentHex, maxAbs: qkvMax }) +
          `</div>` +
          `<div class="qkv-card">` +
            `<div class="qkv-card-title">K<sub>${k}</sub> = X<sub>${k}</sub>·W<sub>K</sub> <small>「${escapeHtml(tokK.text)}」</small></div>` +
            renderDivergingBarsHtml(K_k, kLabels, engine, { accent: accentHex, maxAbs: qkvMax }) +
          `</div>` +
          `<div class="qkv-card">` +
            `<div class="qkv-card-title">V<sub>${k}</sub> = X<sub>${k}</sub>·W<sub>V</sub> <small>「${escapeHtml(tokK.text)}」</small></div>` +
            renderDivergingBarsHtml(V_k, valueLabels, engine, { accent: accentHex, maxAbs: qkvMax }) +
          `</div>` +
        `</div>` +
        `<details class="matrix-details">` +
          `<summary>展开验证 ${escapeHtml(hd.shortName)} 投影矩阵 W<sub>Q</sub> (8×4) 与 X<sub>${q}</sub> · W<sub>Q</sub> = Q<sub>${q}</sub></summary>` +
          `<div class="matrix-table-wrap">` +
            `<table class="matrix-table">` +
              `<thead><tr><th>维度</th><th>X<sub>${q}</sub></th><th>q₀</th><th>q₁</th><th>q₂</th><th>q₃</th></tr></thead>` +
              `<tbody>${wqRows}${wqResultRow}</tbody>` +
            `</table>` +
          `</div>` +
        `</details>` +
      `</section>`;

    // Step 4 Zone: Element-wise dot product + styled CSS fraction + causal mask status
    const prodItems = [];
    for (let d = 0; d < dK; d++) {
      const qv = Q_q[d] || 0;
      const kv = K_k[d] || 0;
      const p = qv * kv;
      const signCls = Math.abs(p) < 0.005 ? 'is-zero' : (p > 0 ? 'is-pos' : 'is-neg');
      prodItems.push(
        `<div class="dot-item ${signCls}">` +
          `<span class="dot-dim">q<sub>${d}</sub> × k<sub>${d}</sub></span>` +
          `<span class="dot-expr">${safeFmtNum(engine, qv, 2)} × ${safeFmtNum(engine, kv, 2)}</span>` +
          `<span class="dot-val">${fmtSigned(engine, p, 2)}</span>` +
        `</div>`
      );
    }

    const maskBadgeHtml = isMasked
      ? `<div class="mask-status is-masked">因果掩码生效：k (${k}) &gt; q (${q}) ⇒ 分数被置为 <strong>−∞</strong>（未来词不可见，Softmax 后为 0%）</div>`
      : (causal
        ? `<div class="mask-status is-allowed">因果掩码允许：k (${k}) ≤ q (${q})，当前位置可关注历史词与自身</div>`
        : `<div class="mask-status is-off">双向编码模式：未启用因果掩码，可同时关注前后文</div>`);

    const step4Html =
      `<section class="step-zone${spot(4)}" data-step-zone="4">` +
        `<div class="step-zone-head">` +
          `<span class="step-badge">Step 4</span>` +
          `<h4 class="step-zone-title">点积相似度与缩放 Q<sub>${q}</sub>·K<sub>${k}</sub><sup>T</sup> / (${useScaling ? '√dₖ' : '1'}·T)</h4>` +
          `<span class="step-zone-note">${useScaling ? `√dₖ = ${safeFmtNum(engine, sqrtDk, 2)}` : '已关闭 √dₖ 缩放'} · T = ${safeFmtNum(engine, temp, 2)}</span>` +
        `</div>` +
        `<div class="dot-products">${prodItems.join('')}</div>` +
        `<div class="score-equation">` +
          `<span class="eq-label">原始点积 raw =</span>` +
          `<strong class="eq-raw">${safeFmtNum(engine, raw, 2)}</strong>` +
          `<span class="eq-sep" aria-hidden="true">⇒</span>` +
          `<span class="math-frac">` +
            `<span class="math-num">${safeFmtNum(engine, raw, 2)}</span>` +
            `<span class="math-den">${useScaling ? `√${dK} · ${safeFmtNum(engine, temp, 2)}` : `无缩放 1.00 · ${safeFmtNum(engine, temp, 2)}`}</span>` +
          `</span>` +
          `<span class="eq-eq">=</span>` +
          `<strong class="eq-scaled">${safeFmtNum(engine, scaled, 2)}</strong>` +
          (isMasked ? `<span class="eq-sep" aria-hidden="true">→</span><strong class="eq-masked">−∞</strong>` : '') +
        `</div>` +
        maskBadgeHtml +
      `</section>`;

    // Step 5 Zone: Shifted Softmax readout + ALL-N probability bars + Shannon Entropy
    let unmaskedCount = 0;
    for (let j = 0; j < n; j++) {
      if (!(causal && j > q)) unmaskedCount++;
    }
    const entTag = getEntropyLabel(entropy, unmaskedCount);

    const softmaxReadoutHtml = isMasked
      ? `<div class="softmax-readout is-masked">` +
          `<span class="math-frac">` +
            `<span class="math-num">exp(−∞) = 0</span>` +
            `<span class="math-den">Σ exp = ${safeFmtNum(engine, rowExp.sum, 3)}</span>` +
          `</span>` +
          `<span class="eq-eq">=</span>` +
          `<strong>0.0%</strong>` +
          `<span class="entropy-pill">熵 H = <strong>${safeFmtNum(engine, entropy, 2)}</strong> nat · ${escapeHtml(entTag)}</span>` +
        `</div>`
      : `<div class="softmax-readout">` +
          `<span class="math-frac">` +
            `<span class="math-num">exp(${safeFmtNum(engine, maskedVal, 2)} − ${safeFmtNum(engine, rowExp.maxLogit, 2)}) = ${safeFmtNum(engine, rowExp.exps[k], 3)}</span>` +
            `<span class="math-den">Σ<sub>j</sub> exp(s<sub>${q}j</sub> − ${safeFmtNum(engine, rowExp.maxLogit, 2)}) = ${safeFmtNum(engine, rowExp.sum, 3)}</span>` +
          `</span>` +
          `<span class="eq-eq">=</span>` +
          `<strong class="softmax-pct" style="color:${accentHex};">${safeFmtPct(engine, w, 1)}</strong>` +
          `<span class="entropy-pill">熵 H = <strong>${safeFmtNum(engine, entropy, 2)}</strong> nat · ${escapeHtml(entTag)}</span>` +
        `</div>`;

    const softBars = [];
    for (let j = 0; j < n; j++) {
      const rowMasked = causal && j > q;
      const rw = rowWeights[j] || 0;
      const tok = tokens[j];
      const pctWidth = rowMasked ? 0 : Math.max(0, Math.min(100, rw * 100));
      softBars.push(
        `<div class="soft-bar-row${j === k ? ' is-active' : ''}${rowMasked ? ' is-masked' : ''}">` +
          `<span class="soft-bar-tok" title="#${j} ${escapeHtml(tok.text)}">` +
            `<span class="soft-bar-idx">${j}</span>` +
            `<span class="soft-bar-text">${escapeHtml(tok.text)}</span>` +
          `</span>` +
          `<div class="soft-bar-track">` +
            (rowMasked
              ? `<span class="soft-bar-mask-bg" aria-hidden="true"></span>`
              : `<span class="soft-bar-fill" style="width:${pctWidth.toFixed(2)}%;background:${accentHex};"></span>`) +
          `</div>` +
          `<span class="soft-bar-val">${rowMasked ? '-∞ → 0%' : safeFmtPct(engine, rw, 1)}</span>` +
        `</div>`
      );
    }

    const step5Html =
      `<section class="step-zone${spot(5)}" data-step-zone="5">` +
        `<div class="step-zone-head">` +
          `<span class="step-badge">Step 5</span>` +
          `<h4 class="step-zone-title">Softmax 归一化（减去最大值防溢出）</h4>` +
          `<span class="step-zone-note">Query「${escapeHtml(tokQ.text)}」对全部 ${n} 个 Key 词的分布</span>` +
        `</div>` +
        softmaxReadoutHtml +
        `<div class="soft-bars">${softBars.join('')}</div>` +
      `</section>`;

    // Step 6 Zone: α_ij * V_j + Top-3 contributor chips + final output z_i
    const contribVec = V_k.map((v) => v * w);
    const ranked = [];
    for (let j = 0; j < n; j++) {
      if (causal && j > q) continue;
      ranked.push({ j, w: rowWeights[j] || 0, text: tokens[j].text });
    }
    ranked.sort((a, b) => b.w - a.w);
    const top3 = ranked.slice(0, 3);

    const chipsHtml = top3.map((item, rankIdx) =>
      `<span class="contrib-chip${item.j === k ? ' is-active' : ''}" ` +
      `style="${item.j === k ? `border-color:${accentHex};` : ''}">` +
        `<span class="contrib-rank">#${rankIdx + 1}</span>` +
        `<span class="contrib-tok">${escapeHtml(item.text)}</span>` +
        `<span class="contrib-pct" style="color:${accentHex};">${safeFmtPct(engine, item.w, 1)}</span>` +
      `</span>`
    ).join('');

    let outMax = 0.8;
    for (let d = 0; d < dK; d++) {
      outMax = Math.max(outMax, Math.abs(contribVec[d] || 0), Math.abs(outVec[d] || 0));
    }

    const step6Html =
      `<section class="step-zone${spot(6)}" data-step-zone="6">` +
        `<div class="step-zone-head">` +
          `<span class="step-badge">Step 6</span>` +
          `<h4 class="step-zone-title">加权求和输出：z<sub>${q}</sub> = Σ α<sub>${q}j</sub> · V<sub>j</sub> ∈ ℝ⁴</h4>` +
          `<span class="step-zone-note">融合语义与位置信息的上下文向量</span>` +
        `</div>` +
        `<div class="contrib-top-row">` +
          `<span class="contrib-label">Top-${top3.length} 贡献词：</span>` +
          `<div class="contrib-chips">${chipsHtml}</div>` +
        `</div>` +
        `<div class="output-grid">` +
          `<div class="output-card">` +
            `<div class="qkv-card-title">当前词对贡献 α<sub>${q},${k}</sub>·V<sub>${k}</sub> <small>${safeFmtPct(engine, w, 1)} ×「${escapeHtml(tokK.text)}」</small></div>` +
            renderDivergingBarsHtml(contribVec, valueLabels, engine, { accent: accentHex, maxAbs: outMax }) +
          `</div>` +
          `<div class="output-card is-final">` +
            `<div class="qkv-card-title">最终输出向量 z<sub>${q}</sub> <small>Σ α<sub>${q}j</sub>·V<sub>j</sub>（全部 ${unmaskedCount} 项之和）</small></div>` +
            renderDivergingBarsHtml(outVec, valueLabels, engine, { accent: accentHex, maxAbs: outMax }) +
          `</div>` +
        `</div>` +
      `</section>`;

    container.innerHTML =
      `<div class="sandbox-inner">` +
        headerHtml +
        step1Html +
        step2Html +
        step3Html +
        step4Html +
        step5Html +
        step6Html +
      `</div>`;
  }

  const AttentionPanels = {
    renderHeatmap,
    renderHeadThumbnails,
    renderSandbox,
    renderPipeline
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AttentionPanels;
  }
  root.AttentionPanels = AttentionPanels;
})(typeof globalThis !== 'undefined' ? globalThis : window);
