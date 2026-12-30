/**
 * Transformer Self-Attention Interactive Lab — 6-Step Interactive Pipeline & Q/K/V Numerical Sandbox
 * Pure zero-dependency vanilla JavaScript (ES6+, compatible with inline single-file HTML).
 *
 * Exposes window.AttnLab.PipelineView = { mount(container, callbacks), update(state) }.
 */
(function (global) {
  'use strict';

  const AttnLab = (global.AttnLab = global.AttnLab || {});

  // =========================================================================
  // 6-Step Pedagogical Specification
  // =========================================================================

  const STEPS = [
    {
      step: 1,
      title: 'Tokenization',
      sub: '分词与 ID 映射',
      regionBadge: '联动高亮：例句与分词区',
      stageTitle: 'Tokenization · 分词与词表 ID 映射',
      explanation:
        '模型无法直接读取原始字符串，首先将句子切分为长度为 N 的词元（Token）序列，并为每个词元赋予位置索引 pos、词表整数 ID 与词性/语义角色。点击任意词元芯片可将其锁定为当前 Query。',
      formulaHtml:
        '<span class="math"><span class="math-var">S</span><span class="math-op">&rarr;</span>' +
        '[<span class="math-var">t</span><span class="math-sub">0</span>, ' +
        '<span class="math-var">t</span><span class="math-sub">1</span>, &hellip;, ' +
        '<span class="math-var">t</span><span class="math-sub">N&minus;1</span>],&nbsp; ' +
        '<span class="math-var">id</span><span class="math-sub">i</span><span class="math-op">&isin;</span>&#8484;<span class="math-sup">+</span></span>',
    },
    {
      step: 2,
      title: 'Embedding',
      sub: '词嵌入 + 位置编码 xᵢ = eᵢ + PE',
      regionBadge: '联动高亮：Query 词元行',
      stageTitle: 'Embedding + Positional Encoding · 词嵌入与位置编码',
      explanation:
        '每个词元查表映射为连续稠密的 8 维词嵌入向量 eᵢ；由于自注意力本身不含词序信息，再叠加 Vaswani 正弦/余弦位置编码 0.35·PE(pos)，合成送入注意力层的输入向量 xᵢ。',
      formulaHtml:
        '<span class="math"><span class="math-var">x</span><span class="math-sub">i</span>' +
        '<span class="math-op">=</span><span class="math-var">e</span><span class="math-sub">i</span>' +
        '<span class="math-op">+</span>0.35 &middot; PE(<span class="math-var">pos</span>=<span class="math-var">i</span>)' +
        '<span class="math-op">&isin;</span>&#8477;<span class="math-sup">8</span></span>',
    },
    {
      step: 3,
      title: '生成 Q/K/V 向量',
      sub: '线性投影 Q, K, V',
      regionBadge: '联动高亮：多头与 Q/K 交互区',
      stageTitle: '线性投影 · 生成 Query / Key / Value 向量',
      explanation:
        '每个注意力头拥有独立投影矩阵 W_Q、W_K、W_V，将输入表示映射到三种分工角色：Query（当前词想寻找什么线索）、Key（候选词提供什么匹配标签）、Value（被选中后传递什么语义内容）。',
      formulaHtml:
        '<span class="math"><span class="math-var">q</span><span class="math-sub">i</span><span class="math-op">=</span>' +
        '<span class="math-var">x</span><span class="math-sub">i</span><span class="math-var">W</span><span class="math-sub">Q</span>,&nbsp; ' +
        '<span class="math-var">k</span><span class="math-sub">j</span><span class="math-op">=</span>' +
        '<span class="math-var">x</span><span class="math-sub">j</span><span class="math-var">W</span><span class="math-sub">K</span>,&nbsp; ' +
        '<span class="math-var">v</span><span class="math-sub">j</span><span class="math-op">=</span>' +
        '<span class="math-var">x</span><span class="math-sub">j</span><span class="math-var">W</span><span class="math-sub">V</span></span>',
    },
    {
      step: 4,
      title: '点积缩放',
      sub: 'QKᵀ / (τ√dₖ) + 掩码',
      regionBadge: '联动高亮：温度缩放与分数',
      stageTitle: '缩放点积打分 · QKᵀ / (τ√dₖ) 与因果掩码',
      explanation:
        '将当前 Query 向量 qᵢ 与候选 Key 向量 kⱼ 逐维相乘求和得到匹配度，除以 τ√dₖ 抑制高维点积方差膨胀；若开启 GPT 因果掩码，所有未来位置（j > i）加上 −∞ 强制遮蔽。',
      formulaHtml:
        '<span class="math"><span class="math-var">s</span><span class="math-sub">ij</span><span class="math-op">=</span>' +
        '<span class="math-frac"><span class="math-num"><span class="math-var">q</span><span class="math-sub">i</span> &middot; ' +
        '<span class="math-var">k</span><span class="math-sub">j</span></span>' +
        '<span class="math-den">&tau;&radic;<span class="math-var">d</span><span class="math-sub">k</span></span></span>' +
        '<span class="math-op">+</span><span class="math-var">M</span><span class="math-sub">ij</span></span>',
    },
    {
      step: 5,
      title: 'Softmax 归一化',
      sub: '概率分布 αᵢⱼ',
      regionBadge: '联动高亮：连线权重与热力图',
      stageTitle: 'Softmax 概率归一化 · 注意力权重分布 αᵢⱼ',
      explanation:
        '对当前 Query 行的全部候选得分执行数值稳定 Softmax（先减去行最大值 z_max 再取指数并归一化），将得分转化为总和为 100% 的概率分布；被遮蔽的 −∞ 项经指数后精确归零。',
      formulaHtml:
        '<span class="math">&alpha;<span class="math-sub">ij</span><span class="math-op">=</span>' +
        '<span class="math-frac"><span class="math-num">exp(<span class="math-var">z</span><span class="math-sub">j</span> &minus; <span class="math-var">z</span><span class="math-sub">max</span>)</span>' +
        '<span class="math-den">&sum;<span class="math-sub">m</span> exp(<span class="math-var">z</span><span class="math-sub">m</span> &minus; <span class="math-var">z</span><span class="math-sub">max</span>)</span></span></span>',
    },
    {
      step: 6,
      title: '加权求和输出 V',
      sub: '上下文向量 zᵢ = ∑αᵢⱼvⱼ',
      regionBadge: '联动高亮：目标词价值加权',
      stageTitle: '加权求和输出 V · 合成上下文向量 zᵢ',
      explanation:
        '以 Softmax 注意力概率 αᵢⱼ 为权重对全部候选词的 Value 向量 vⱼ 加权融合，合成融合语境的新语义向量 zᵢ。权重越大的词元，其语义特征对输出向量的拉动越强。',
      formulaHtml:
        '<span class="math"><span class="math-var">z</span><span class="math-sub">i</span><span class="math-op">=</span>' +
        '&sum;<span class="math-sub">j=0</span><span class="math-sup">N&minus;1</span> ' +
        '&alpha;<span class="math-sub">ij</span><span class="math-var">v</span><span class="math-sub">j</span>' +
        '<span class="math-op">&isin;</span>&#8477;<span class="math-sup">8</span></span>',
    },
  ];

  // =========================================================================
  // Utility & XSS-Safe Formatting Helpers
  // =========================================================================

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cleanZero(num, digits) {
    const threshold = Math.pow(10, -(digits + 1)) * 5;
    return Math.abs(num) < threshold ? 0 : num;
  }

  function fmtSigned(num, digits) {
    const d = digits === undefined ? 2 : digits;
    if (!Number.isFinite(num)) return num < 0 ? '&minus;&infin;' : '+&infin;';
    const v = cleanZero(num, d);
    return (v >= 0 ? '+' : '&minus;') + Math.abs(v).toFixed(d);
  }

  function fmtSignedPlain(num, digits) {
    const d = digits === undefined ? 2 : digits;
    if (!Number.isFinite(num)) return num < 0 ? '-∞' : '+∞';
    const v = cleanZero(num, d);
    return (v >= 0 ? '+' : '-') + Math.abs(v).toFixed(d);
  }

  function fmtFixed(num, digits) {
    const d = digits === undefined ? 2 : digits;
    if (!Number.isFinite(num)) return num < 0 ? '&minus;&infin;' : '&infin;';
    const v = cleanZero(num, d);
    return v.toFixed(d);
  }

  function fmtPct(weight) {
    const p = Math.max(0, Math.min(100, (Number(weight) || 0) * 100));
    return p.toFixed(1) + '%';
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function isDarkTheme(state) {
    if (state && state.theme === 'dark') return true;
    if (state && state.theme === 'light') return false;
    if (typeof document !== 'undefined' && document.documentElement) {
      return document.documentElement.getAttribute('data-theme') === 'dark';
    }
    return false;
  }

  function getHeadColor(head, dark) {
    if (!head) return dark ? '#818CF8' : '#4F46E5';
    return dark ? (head.darkColor || head.color) : head.color;
  }

  function vecNorm(vec) {
    let s = 0;
    for (let i = 0; i < vec.length; i++) s += vec[i] * vec[i];
    return Math.sqrt(s);
  }

  // =========================================================================
  // Minimal Zero-Specificity Helper Styles (:where)
  // Fully yields to src/styles.css while styling auxiliary interactive elements.
  // =========================================================================

  function ensureHelperStyles() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('attnlab-pipeline-helper-styles')) return;

    const style = document.createElement('style');
    style.id = 'attnlab-pipeline-helper-styles';
    style.textContent = `
      :where(.pipe-step-head) {
        display: flex;
        align-items: center;
        gap: 6px;
        width: 100%;
      }
      :where(.pipe-focus-pill) {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 9px;
        border-radius: var(--radius-pill, 999px);
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-subtle, #e4e4e7);
        color: var(--text-secondary, #52525b);
        font-family: var(--font-sans, system-ui, sans-serif);
        font-size: 0.71rem;
        font-weight: 600;
        white-space: nowrap;
      }
      :where(.pipe-head-dot) {
        display: inline-block;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        flex-shrink: 0;
      }
      :where(.pipe-head-notice) {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px 12px;
        padding: 9px 12px;
        border-radius: var(--radius-md, 10px);
        background: var(--accent-soft, rgba(79, 70, 229, 0.08));
        border: 1px dashed var(--accent-border, rgba(79, 70, 229, 0.35));
        font-size: 0.77rem;
        color: var(--text-secondary, #52525b);
      }
      :where(.pipe-head-chips) {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      :where(.pipe-head-chip) {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 9px;
        border-radius: var(--radius-pill, 999px);
        border: 1px solid var(--border-subtle, #e4e4e7);
        background: var(--bg-surface, #ffffff);
        color: var(--text-primary, #18181b);
        font-size: 0.71rem;
        font-weight: 600;
        cursor: pointer;
        transition: transform 0.12s ease, border-color 0.14s ease;
      }
      :where(.pipe-head-chip:hover) {
        transform: translateY(-1px);
      }
      :where(.pipe-raw-bar) {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px 12px;
        padding: 9px 12px;
        border-radius: var(--radius-md, 10px);
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-subtle, #e4e4e7);
        font-size: 0.8rem;
        color: var(--text-secondary, #52525b);
      }
      :where(.pipe-raw-quote) {
        font-family: var(--font-mono, monospace);
        font-size: 0.78rem;
        font-weight: 600;
        color: var(--text-primary, #18181b);
        word-break: break-word;
      }
      :where(.pipe-chip-top) {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        width: 100%;
        font-family: var(--font-mono, monospace);
        font-size: 0.65rem;
        color: var(--text-muted, #71717a);
      }
      :where(.pipe-chip-tag) {
        padding: 1px 5px;
        border-radius: 4px;
        font-size: 0.62rem;
        font-weight: 700;
        background: var(--accent, #4f46e5);
        color: var(--on-accent, #ffffff);
      }
      :where(.pipe-chip-tag.is-key-tag) {
        background: var(--target-border, #d97706);
        color: #0b0e14;
      }
      :where(.pipe-chip-word) {
        font-size: 0.92rem;
        font-weight: 700;
        line-height: 1.25;
      }
      :where(.pipe-vec-sub) {
        font-size: 0.71rem;
        color: var(--text-muted, #71717a);
        margin-top: -5px;
      }
      :where(.pipe-vec-label) {
        font-size: 0.7rem;
        color: var(--text-secondary, #52525b);
        width: 56px;
        flex-shrink: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      :where(.pipe-vec-item.is-match-dim) {
        background: color-mix(in srgb, var(--pos-color, #2563eb) 9%, transparent);
        border-radius: 5px;
        padding: 1px 4px;
        margin: -1px -4px;
      }
      :where(.pipe-live-hint) {
        font-size: 0.76rem;
        color: var(--text-muted, #71717a);
        padding: 8px 12px;
        border-radius: var(--radius-md, 10px);
        background: var(--bg-surface, #ffffff);
        border: 1px solid var(--border-subtle, #e4e4e7);
        line-height: 1.45;
      }
      :where(.pipe-dot-left) {
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-width: 0;
      }
      :where(.pipe-table-scroll) {
        width: 100%;
        overflow-x: auto;
      }
      :where(.pipe-dot-table tr.is-top-contrib td) {
        background: color-mix(in srgb, var(--pos-color, #2563eb) 10%, transparent);
      }
      :where(.pipe-formula-chain) {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 5px 8px;
        font-family: var(--font-mono, monospace);
        font-variant-numeric: tabular-nums;
        font-size: 0.76rem;
      }
      :where(.pipe-mask-pill) {
        display: inline-flex;
        align-items: center;
        padding: 2px 7px;
        border-radius: 5px;
        font-weight: 700;
        background: color-mix(in srgb, var(--neg-color, #e11d48) 14%, transparent);
        color: var(--neg-color, #e11d48);
        border: 1px solid color-mix(in srgb, var(--neg-color, #e11d48) 36%, transparent);
      }
      :where(.pipe-sub-heading) {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 0.76rem;
        font-weight: 700;
        color: var(--text-primary, #18181b);
        margin-bottom: 2px;
      }
      :where(.pipe-sub-note) {
        font-size: 0.69rem;
        font-weight: 500;
        color: var(--text-muted, #71717a);
      }
      :where(button.pipe-cand-row),
      :where(button.pipe-softmax-row),
      :where(button.pipe-contrib-row) {
        width: 100%;
        text-align: left;
        cursor: pointer;
        appearance: none;
        font-family: inherit;
      }
      :where(button.pipe-cand-row) {
        border: 1px solid transparent;
        background: transparent;
      }
      :where(button.pipe-cand-row:hover) {
        background: var(--bg-subtle, #f3f4f6);
      }
      :where(button.pipe-softmax-row) {
        background: transparent;
      }
      :where(.pipe-cand-bar-fill.is-masked-fill) {
        width: 100%;
        background: repeating-linear-gradient(
          -45deg,
          var(--mask-bg, #f1f2f5),
          var(--mask-bg, #f1f2f5) 4px,
          var(--mask-stripe, rgba(113, 113, 122, 0.2)) 4px,
          var(--mask-stripe, rgba(113, 113, 122, 0.2)) 8px
        );
      }
      :where(.pipe-softmax-foot) {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 6px 12px;
        padding: 7px 8px 2px;
        margin-top: 2px;
        border-top: 1px dashed var(--border-subtle, #e4e4e7);
        font-family: var(--font-mono, monospace);
        font-variant-numeric: tabular-nums;
        font-size: 0.7rem;
        color: var(--text-muted, #71717a);
      }
      :where(.pipe-kpi-grid) {
        display: flex;
        flex-direction: column;
        gap: 6px;
        font-size: 0.78rem;
      }
      :where(.pipe-kpi-line) {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      :where(.pipe-kpi-val) {
        font-family: var(--font-mono, monospace);
        font-variant-numeric: tabular-nums;
        font-weight: 700;
        color: var(--text-primary, #18181b);
      }
      :where(.pipe-entropy-meter) {
        width: 100%;
        height: 7px;
        border-radius: var(--radius-pill, 999px);
        background: var(--bg-subtle, #f3f4f6);
        overflow: hidden;
      }
      :where(.pipe-entropy-fill) {
        height: 100%;
        border-radius: var(--radius-pill, 999px);
        transition: width 0.16s ease;
      }
      :where(.pipe-contrib-rest) {
        padding: 6px 10px;
        border-radius: 7px;
        border: 1px dashed var(--border-subtle, #e4e4e7);
        font-size: 0.73rem;
        color: var(--text-muted, #71717a);
        text-align: center;
        font-variant-numeric: tabular-nums;
      }
      :where(.pipe-output-right) {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-width: 0;
      }
      :where(.pipe-sim-list) {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin: 2px 0;
      }
      :where(.pipe-sim-row) {
        display: grid;
        grid-template-columns: minmax(76px, 112px) minmax(0, 1fr) 44px;
        align-items: center;
        gap: 8px;
        font-size: 0.75rem;
      }
      :where(.pipe-sim-tok) {
        font-weight: 600;
        color: var(--text-primary, #18181b);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      :where(.pipe-sim-track) {
        height: 8px;
        border-radius: var(--radius-pill, 999px);
        background: var(--bg-subtle, #f3f4f6);
        overflow: hidden;
      }
      :where(.pipe-sim-fill) {
        height: 100%;
        border-radius: var(--radius-pill, 999px);
      }
      :where(.pipe-sim-val) {
        font-family: var(--font-mono, monospace);
        font-variant-numeric: tabular-nums;
        font-weight: 700;
        text-align: right;
      }
      @media (max-width: 640px) {
        :where(.pipe-plus-op) {
          margin: 0 auto;
        }
        :where(.pipe-vec-label) {
          width: 48px;
          font-size: 0.66rem;
        }
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // Reusable HTML Sub-Renderers
  // =========================================================================

  function renderArrowSvg() {
    return (
      '<span class="pipe-arrow" aria-hidden="true">' +
      '<svg width="15" height="15" viewBox="0 0 16 16" fill="none">' +
      '<path d="M3 8h9.5M9.2 4.5L12.8 8l-3.6 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>' +
      '</span>'
    );
  }

  /**
   * Render an 8-dimensional signed horizontal bar card (.pipe-vec-card)
   * matching src/styles.css (.pipe-vec-title, .pipe-vec-grid, .pipe-vec-item,
   * .pipe-vec-dim, .pipe-vec-bar-wrap, .pipe-vec-bar.is-pos/.is-neg, .pipe-vec-val).
   */
  function renderVectorCard(options) {
    const Engine = AttnLab.Engine;
    const dimLabels = (Engine && Engine.DIM_LABELS) || [
      'd0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7',
    ];
    const vec = options.vector || [];
    const maxAbs = Math.max(0.5, Number(options.maxAbs) || 1.5);
    const highlightDims = options.highlightDims || null;
    const accentTag = options.accentColor
      ? '<span class="pipe-head-dot" style="background:' + options.accentColor + ';margin-right:6px;"></span>'
      : '';

    let rowsHtml = '';
    for (let d = 0; d < vec.length; d++) {
      const rawVal = Number(vec[d]) || 0;
      const val = cleanZero(rawVal, 2);
      const isNeg = val < 0;
      const signCls = isNeg ? 'is-neg' : 'is-pos';
      const pct = Math.min(50, (Math.abs(val) / maxAbs) * 50);
      const matchCls = highlightDims && highlightDims.has(d) ? ' is-match-dim' : '';
      const label = escapeHtml(dimLabels[d] || ('d' + d));

      rowsHtml +=
        '<div class="pipe-vec-item' + matchCls + '" title="d' + d + ' ' + label + ': ' + fmtSignedPlain(rawVal, 4) + '">' +
        '<span class="pipe-vec-dim">d' + d + '</span>' +
        '<span class="pipe-vec-label">' + label + '</span>' +
        '<div class="pipe-vec-bar-wrap">' +
        '<span class="pipe-vec-bar ' + signCls + '" style="width:' + pct.toFixed(2) + '%;"></span>' +
        '</div>' +
        '<span class="pipe-vec-val ' + signCls + '">' + fmtSigned(val, 2) + '</span>' +
        '</div>';
    }

    return (
      '<div class="pipe-vec-card">' +
      '<div class="pipe-vec-title">' +
      '<span>' + accentTag + options.titleHtml + '</span>' +
      (options.badgeHtml
        ? '<span style="font-size:0.68rem;font-family:var(--font-mono,monospace);color:var(--text-muted);">' + options.badgeHtml + '</span>'
        : '') +
      '</div>' +
      (options.subtitleHtml ? '<div class="pipe-vec-sub">' + options.subtitleHtml + '</div>' : '') +
      '<div class="pipe-vec-grid">' + rowsHtml + '</div>' +
      '</div>'
    );
  }

  /**
   * Render compact 8-cell color-coded Value vector strip (.pipe-contrib-mini-vec).
   */
  function renderMiniVectorStrip(vec) {
    const Engine = AttnLab.Engine;
    const dimLabels = (Engine && Engine.DIM_LABELS) || [];

    let cells = '';
    for (let d = 0; d < vec.length; d++) {
      const v = Number(vec[d]) || 0;
      const signCls = v < 0 ? 'is-neg' : 'is-pos';
      const tip = 'd' + d + ' ' + escapeHtml(dimLabels[d] || '') + ': ' + fmtSignedPlain(v, 2);

      cells +=
        '<span class="' + signCls + '" title="' + tip + '">' +
        (v >= 0 ? '+' : '-') + Math.abs(cleanZero(v, 1)).toFixed(1) +
        '</span>';
    }
    return '<div class="pipe-contrib-mini-vec" aria-label="8维 Value 向量条">' + cells + '</div>';
  }

  function renderAllHeadsNotice(activeHead, effectiveHeadIdx, dark) {
    if (activeHead !== 'all') return '';
    const Engine = AttnLab.Engine;
    const heads = (Engine && Engine.HEADS) || [];
    const activeObj = heads[effectiveHeadIdx] || heads[0];

    let chips = '';
    for (let h = 0; h < heads.length; h++) {
      const hd = heads[h];
      const col = getHeadColor(hd, dark);
      const isCur = h === effectiveHeadIdx;
      const borderStyle = isCur
        ? 'border-color:' + col + ';box-shadow:0 0 0 1px ' + col + ';'
        : '';
      chips +=
        '<button type="button" class="pipe-head-chip" data-action="select-head" data-head="' + h + '" style="' + borderStyle + '">' +
        '<span class="pipe-head-dot" style="background:' + col + ';"></span>' +
        escapeHtml(hd.name + ' · ' + hd.title) +
        '</button>';
    }

    return (
      '<div class="pipe-head-notice">' +
      '<span>当前处于 <strong>全部合并视图</strong>，下方 8 维向量明细默认以 <strong>' +
      escapeHtml(activeObj ? activeObj.name + ' (' + activeObj.title + ')' : 'Head 1 (指代消歧)') +
      '</strong> 为示例；点击可快速切换独立头：</span>' +
      '<div class="pipe-head-chips">' + chips + '</div>' +
      '</div>'
    );
  }

  // =========================================================================
  // Step 1 .. Step 6 Body Renderers
  // =========================================================================

  function renderStep1(evaluation, qi, kj) {
    const model = evaluation.model;
    const infos = model.tokenInfos || [];
    const N = infos.length;

    let chipsHtml = '';
    for (let i = 0; i < N; i++) {
      const info = infos[i];
      const isQ = i === qi;
      const isK = i === kj;
      const cls =
        'pipe-token-chip' +
        (isQ ? ' is-query' : '') +
        (isK ? ' is-key' : '');

      let tag = '';
      if (isQ && isK) {
        tag = '<span class="pipe-chip-tag">Q&middot;K</span>';
      } else if (isQ) {
        tag = '<span class="pipe-chip-tag">Q</span>';
      } else if (isK) {
        tag = '<span class="pipe-chip-tag is-key-tag">K</span>';
      }

      chipsHtml +=
        '<button type="button" class="' + cls + '" data-action="pin-query" data-index="' + i + '" aria-pressed="' + (isQ ? 'true' : 'false') + '">' +
        '<div class="pipe-chip-top"><span>pos ' + i + '</span>' + tag + '</div>' +
        '<span class="pipe-chip-word">' + escapeHtml(info.text) + '</span>' +
        '<span class="pipe-chip-id">ID #' + info.tokenId + '</span>' +
        '<span class="pipe-chip-role">' + escapeHtml(info.roleLabel) + '</span>' +
        '</button>';
    }

    return (
      '<div class="pipe-raw-bar">' +
      '<span style="font-weight:700;">原始句子</span>' +
      '<span class="pipe-raw-quote">&ldquo;' + escapeHtml(model.rawText) + '&rdquo;</span>' +
      '<span style="margin-left:auto;font-size:0.75rem;">&rarr; 分词得到 <strong>' + N + '</strong> 个词元（点击卡片切换 Query）</span>' +
      '</div>' +
      '<div class="pipe-token-strip">' + chipsHtml + '</div>'
    );
  }

  function renderStep2(pair, dark) {
    const qt = pair.queryToken;
    const eVec = qt.embedding || [];
    const peScaled = (qt.positionalEncoding || []).map(function (v) {
      return v * 0.35;
    });
    const xVec = qt.inputVector || [];

    let maxAbs = 1.4;
    const allVals = eVec.concat(peScaled, xVec);
    for (let i = 0; i < allVals.length; i++) {
      const a = Math.abs(allVals[i]);
      if (a > maxAbs) maxAbs = a;
    }

    const tokEsc = escapeHtml(qt.text);
    const qi = pair.queryIndex;

    const cardE = renderVectorCard({
      titleHtml: '词嵌入向量 <span class="math"><span class="math-var">e</span><span class="math-sub">' + qi + '</span></span>',
      subtitleHtml: '&ldquo;' + tokEsc + '&rdquo; &middot; ID #' + qt.tokenId + ' &middot; d<sub>model</sub> = 8',
      badgeHtml: '‖e‖=' + vecNorm(eVec).toFixed(2),
      accentColor: dark ? '#60A5FA' : '#2563EB',
      vector: eVec,
      maxAbs: maxAbs,
    });

    const cardPE = renderVectorCard({
      titleHtml: '位置编码 <span class="math">0.35&middot;PE(' + qi + ')</span>',
      subtitleHtml: 'Vaswani 正弦/余弦位置编码 &middot; pos = ' + qi,
      badgeHtml: 'sin / cos',
      accentColor: dark ? '#FBBF24' : '#D97706',
      vector: peScaled,
      maxAbs: maxAbs,
    });

    const cardX = renderVectorCard({
      titleHtml: '合成输入 <span class="math"><span class="math-var">x</span><span class="math-sub">' + qi + '</span> = <span class="math-var">e</span><span class="math-sub">' + qi + '</span> + 0.35&middot;PE</span>',
      subtitleHtml: '送入注意力层的词元输入表示（pos = ' + qi + '）',
      badgeHtml: '‖x‖=' + vecNorm(xVec).toFixed(2),
      accentColor: dark ? '#818CF8' : '#4F46E5',
      vector: xVec,
      maxAbs: maxAbs,
    });

    return (
      '<div class="pipe-vec-layout">' +
      cardE +
      '<span class="pipe-plus-op" aria-hidden="true">+</span>' +
      cardPE +
      '<span class="pipe-plus-op" aria-hidden="true">=</span>' +
      cardX +
      '</div>'
    );
  }

  function renderStep3(pair, dark) {
    const qi = pair.queryIndex;
    const kj = pair.keyIndex;
    const qTok = escapeHtml(pair.queryToken.text);
    const kTok = escapeHtml(pair.keyToken.text);
    const headCol = getHeadColor(pair.head, dark);

    let maxAbs = 1.6;
    const allVals = pair.qVec.concat(pair.kVec, pair.vVec);
    for (let i = 0; i < allVals.length; i++) {
      const a = Math.abs(allVals[i]);
      if (a > maxAbs) maxAbs = a;
    }

    // Highlight top positive product dimensions linking Q and K
    const highlightDims = new Set();
    let maxProd = 0;
    for (let d = 0; d < pair.products.length; d++) {
      if (pair.products[d] > maxProd) maxProd = pair.products[d];
    }
    if (maxProd > 0.25) {
      for (let d = 0; d < pair.products.length; d++) {
        if (pair.products[d] >= maxProd * 0.6) highlightDims.add(d);
      }
    }

    const cardQ = renderVectorCard({
      titleHtml: 'Query 向量 <span class="math"><span class="math-var">q</span>[' + qi + ']</span> &middot; &ldquo;' + qTok + '&rdquo;',
      subtitleHtml: '我想找什么线索？',
      badgeHtml: '‖q‖=' + vecNorm(pair.qVec).toFixed(2),
      accentColor: headCol,
      vector: pair.qVec,
      maxAbs: maxAbs,
      highlightDims: highlightDims,
    });

    const cardK = renderVectorCard({
      titleHtml: 'Key 向量 <span class="math"><span class="math-var">k</span>[' + kj + ']</span> &middot; &ldquo;' + kTok + '&rdquo;',
      subtitleHtml: '我能提供什么标签？',
      badgeHtml: '‖k‖=' + vecNorm(pair.kVec).toFixed(2),
      accentColor: dark ? '#2DD4BF' : '#0D9488',
      vector: pair.kVec,
      maxAbs: maxAbs,
      highlightDims: highlightDims,
    });

    const cardV = renderVectorCard({
      titleHtml: 'Value 向量 <span class="math"><span class="math-var">v</span>[' + kj + ']</span> &middot; &ldquo;' + kTok + '&rdquo;',
      subtitleHtml: '被选中后传递什么语义内容？',
      badgeHtml: '‖v‖=' + vecNorm(pair.vVec).toFixed(2),
      accentColor: dark ? '#C084FC' : '#9333EA',
      vector: pair.vVec,
      maxAbs: maxAbs,
    });

    return (
      '<div class="pipe-vec-layout">' + cardQ + cardK + cardV + '</div>' +
      '<div class="pipe-live-hint">' +
      '实时联动提示：在上方连线视图或热力图矩阵中悬停/点击任意词元与单元格，' +
      '<strong>q[' + qi + ']</strong>、<strong>k[' + kj + ']</strong>、<strong>v[' + kj + ']</strong> ' +
      '会同步刷新；蓝色微亮行标出了当前 Query 与 Key 匹配共鸣最强的维度。' +
      '</div>'
    );
  }

  function renderStep4(evaluation, pair, dark) {
    const Engine = AttnLab.Engine;
    const dimLabels = (Engine && Engine.DIM_LABELS) || [];
    const qi = pair.queryIndex;
    const kj = pair.keyIndex;
    const qTok = escapeHtml(pair.queryToken.text);
    const kTok = escapeHtml(pair.keyToken.text);
    const headCol = getHeadColor(pair.head, dark);

    let maxPosProd = 0;
    for (let d = 0; d < pair.products.length; d++) {
      if (pair.products[d] > maxPosProd) maxPosProd = pair.products[d];
    }

    let tableRows = '';
    for (let d = 0; d < pair.qVec.length; d++) {
      const qv = pair.qVec[d];
      const kv = pair.kVec[d];
      const prod = pair.products[d];
      const isTop = maxPosProd > 0.2 && prod > 0 && prod >= maxPosProd * 0.55;
      const prodCls = prod < 0 ? 'is-neg' : 'is-pos';

      tableRows +=
        '<tr class="' + (isTop ? 'is-top-contrib' : '') + '">' +
        '<td>d' + d + ' ' + escapeHtml(dimLabels[d] || '') + (isTop ? ' &#9733;' : '') + '</td>' +
        '<td>' + fmtSigned(qv, 2) + '</td>' +
        '<td style="text-align:center;opacity:0.55;">&times;</td>' +
        '<td>' + fmtSigned(kv, 2) + '</td>' +
        '<td class="' + prodCls + '">' + fmtSigned(prod, 2) + '</td>' +
        '</tr>';
    }

    const maskChain = pair.isMasked
      ? '<span class="pipe-mask-pill">+ Causal Mask (&minus;&infin;) = &minus;&infin;</span>'
      : '';

    const leftCol =
      '<div class="pipe-dot-left">' +
      '<div class="pipe-sub-heading">' +
      '<span>逐维点积明细：q<sub>' + qi + '</sub>(&ldquo;' + qTok + '&rdquo;) &middot; k<sub>' + kj + '</sub>(&ldquo;' + kTok + '&rdquo;)</span>' +
      '<span class="pipe-sub-note">&#9733; 高贡献维度</span>' +
      '</div>' +
      '<div class="pipe-table-scroll">' +
      '<table class="pipe-dot-table">' +
      '<thead><tr>' +
      '<th>维度 d</th>' +
      '<th>q<sub>' + qi + '</sub>[d]</th>' +
      '<th style="text-align:center;">&times;</th>' +
      '<th>k<sub>' + kj + '</sub>[d]</th>' +
      '<th>= 乘积</th>' +
      '</tr></thead>' +
      '<tbody>' + tableRows + '</tbody>' +
      '<tfoot><tr class="is-total">' +
      '<td colspan="4">点积总和 &Sigma; q<sub>' + qi + '</sub>[d] &middot; k<sub>' + kj + '</sub>[d]</td>' +
      '<td>' + fmtFixed(pair.rawDot, 2) + '</td>' +
      '</tr></tfoot>' +
      '</table>' +
      '</div>' +
      '<div class="pipe-dot-formula-box">' +
      '<div class="pipe-formula-chain">' +
      '<span><strong>q<sub>' + qi + '</sub> &middot; k<sub>' + kj + '</sub> = ' + fmtFixed(pair.rawDot, 2) + '</strong></span>' +
      '<span>&rarr; &divide; (&tau;=' + pair.temperature.toFixed(2) + ' &times; &radic;' + pair.dK + '=' + pair.sqrtDk.toFixed(2) + ' = ' + pair.effectiveScale.toFixed(2) + ')</span>' +
      '<span>&rarr; <strong>缩放得分 = ' + fmtFixed(pair.scaled, 2) + '</strong></span>' +
      maskChain +
      '</div>' +
      '</div>' +
      '</div>';

    // Right column: All N candidate Keys scaled score comparison
    const tokens = evaluation.model.tokens;
    const N = tokens.length;
    let maxScoreAbs = 0.5;
    for (let j = 0; j < N; j++) {
      if (evaluation.causalMask && j > qi) continue;
      const a = Math.abs(pair.allScaledForQuery[j]);
      if (a > maxScoreAbs) maxScoreAbs = a;
    }

    let candRows = '';
    for (let j = 0; j < N; j++) {
      const maskedRow = evaluation.causalMask && j > qi;
      const s = pair.allScaledForQuery[j];
      const isKey = j === kj;
      const rowCls =
        'pipe-cand-row' +
        (isKey ? ' is-key' : '') +
        (maskedRow ? ' is-masked' : '');

      let barHtml = '';
      if (maskedRow) {
        barHtml = '<div class="pipe-cand-bar-fill is-masked-fill"></div>';
      } else {
        const pct = clamp((Math.abs(s) / maxScoreAbs) * 100, 2, 100);
        const fillStyle = s < 0
          ? 'width:' + pct.toFixed(1) + '%;'
          : 'width:' + pct.toFixed(1) + '%;background:' + headCol + ';';
        const fillCls = 'pipe-cand-bar-fill ' + (s < 0 ? 'is-neg' : 'is-pos');
        barHtml = '<div class="' + fillCls + '" style="' + fillStyle + '"></div>';
      }

      candRows +=
        '<button type="button" class="' + rowCls + '" data-action="pin-key" data-index="' + j + '" aria-pressed="' + (isKey ? 'true' : 'false') + '">' +
        '<span><span style="opacity:0.55;margin-right:4px;font-family:var(--font-mono,monospace);font-size:0.68rem;">' + j + '</span>' + escapeHtml(tokens[j]) + '</span>' +
        '<div class="pipe-cand-bar-track">' + barHtml + '</div>' +
        '<span>' + (maskedRow ? '&minus;&infin;' : fmtSigned(s, 2)) + '</span>' +
        '</button>';
    }

    const rightCol =
      '<div class="pipe-dot-summary">' +
      '<div class="pipe-candidate-bars">' +
      '<div class="pipe-sub-heading">' +
      '<span>全部 ' + N + ' 个候选 Key 的缩放得分</span>' +
      '<span class="pipe-sub-note">点击任意行切换 Key</span>' +
      '</div>' +
      candRows +
      '</div>' +
      '</div>';

    return '<div class="pipe-dot-layout">' + leftCol + rightCol + '</div>';
  }

  function renderStep5(evaluation, pair, dark) {
    const tokens = evaluation.model.tokens;
    const N = tokens.length;
    const qi = pair.queryIndex;
    const kj = pair.keyIndex;
    const headCol = getHeadColor(pair.head, dark);
    const sm = pair.softmaxRow;
    const temp = pair.temperature;

    let peakIdx = 0;
    let peakW = -1;
    for (let j = 0; j < N; j++) {
      if (pair.allWeightsForQuery[j] > peakW) {
        peakW = pair.allWeightsForQuery[j];
        peakIdx = j;
      }
    }

    let regimeLabel = '';
    if (temp < 0.6) {
      regimeLabel = '低温尖锐态：分布高度集中于单一最高分候选词（近似 argmax）。';
    } else if (temp <= 1.5) {
      regimeLabel = '标准均衡态：在聚焦核心线索与保留次要语境间取得平衡。';
    } else {
      regimeLabel = '高温平缓态：logits 差距被压缩，注意力趋向“雨露均沾”的均匀分布。';
    }

    const entropyRatio = pair.maxEntropy > 1e-9
      ? clamp((pair.entropy / pair.maxEntropy) * 100, 0, 100)
      : 0;

    let rowsHtml = '';
    for (let j = 0; j < N; j++) {
      const maskedRow = evaluation.causalMask && j > qi;
      const z = pair.allScaledForQuery[j];
      const expV = sm.exps[j];
      const w = pair.allWeightsForQuery[j];
      const isKey = j === kj;
      const rowCls =
        'pipe-softmax-row' +
        (isKey ? ' is-key' : '') +
        (maskedRow ? ' is-masked' : '');

      const expStr = maskedRow
        ? '0.000'
        : (expV > 0 && expV < 0.0005 ? '<0.001' : expV.toFixed(3));
      const barWidth = maskedRow ? 0 : clamp(w * 100, 0, 100);

      rowsHtml +=
        '<button type="button" class="' + rowCls + '" data-action="pin-key" data-index="' + j + '" aria-pressed="' + (isKey ? 'true' : 'false') + '">' +
        '<span class="pipe-softmax-tok"><span style="opacity:0.55;margin-right:4px;font-family:var(--font-mono,monospace);font-size:0.66rem;">' + j + '</span>' + escapeHtml(tokens[j]) + '</span>' +
        '<span class="pipe-softmax-logit">' + (maskedRow ? '&minus;&infin;' : fmtSigned(z, 2)) + '</span>' +
        '<span class="pipe-softmax-exp">' + expStr + '</span>' +
        '<div class="pipe-softmax-bar-track"><div class="pipe-softmax-bar-fill" style="width:' + barWidth.toFixed(2) + '%;background:' + headCol + ';"></div></div>' +
        '<span class="pipe-softmax-pct">' + fmtPct(w) + '</span>' +
        '</button>';
    }

    const listHtml =
      '<div class="pipe-softmax-list">' +
      '<div class="pipe-softmax-row is-header">' +
      '<span>候选词 Key</span>' +
      '<span style="text-align:right;">z<sub>j</sub></span>' +
      '<span style="text-align:right;">e<sup>z&minus;z<sub>max</sub></sup></span>' +
      '<span>概率分布</span>' +
      '<span style="text-align:right;">&alpha;<sub>ij</sub></span>' +
      '</div>' +
      rowsHtml +
      '<div class="pipe-softmax-foot">' +
      '<span>z<sub>max</sub> = ' + fmtFixed(sm.maxScore, 2) + '</span>' +
      '<span>&sum; exp(z<sub>m</sub> &minus; z<sub>max</sub>) = ' + sm.sumExp.toFixed(3) + '</span>' +
      '<span>&sum; &alpha;<sub>' + qi + 'j</sub> = 100.0%</span>' +
      '</div>' +
      '</div>';

    const calloutHtml =
      '<div class="pipe-softmax-callout">' +
      '<strong>温度与分布熵诊断</strong>' +
      '<div class="pipe-kpi-grid">' +
      '<div class="pipe-kpi-line"><span>当前温度 &tau;</span><span class="pipe-kpi-val">' + temp.toFixed(2) + '</span></div>' +
      '<div class="pipe-kpi-line"><span>等效缩放 &tau;&radic;d<sub>k</sub></span><span class="pipe-kpi-val">' + pair.effectiveScale.toFixed(2) + '</span></div>' +
      '<div class="pipe-kpi-line"><span>香农熵 H(p)</span><span class="pipe-kpi-val">' + pair.entropy.toFixed(2) + ' / ' + pair.maxEntropy.toFixed(2) + ' bits</span></div>' +
      '<div class="pipe-kpi-line"><span>峰值权重</span><span class="pipe-kpi-val" style="color:' + headCol + ';">' + fmtPct(peakW) + ' (&ldquo;' + escapeHtml(tokens[peakIdx]) + '&rdquo;)</span></div>' +
      '</div>' +
      '<div class="pipe-entropy-meter" title="归一化熵 ' + entropyRatio.toFixed(0) + '%">' +
      '<div class="pipe-entropy-fill" style="width:' + entropyRatio.toFixed(1) + '%;background:' + headCol + ';"></div>' +
      '</div>' +
      '<div>' + regimeLabel + '</div>' +
      '</div>';

    return '<div class="pipe-softmax-layout">' + listHtml + calloutHtml + '</div>';
  }

  /**
   * Pick 2-3 high-insight reference tokens to compare cosine similarity
   * between Output(query) and candidate Value vectors.
   */
  function pickSemanticComparisonCandidates(evaluation, pair) {
    const model = evaluation.model;
    const qi = pair.queryIndex;
    const unmasked = pair.contributions.filter(function (c) {
      return !c.masked;
    });
    if (unmasked.length === 0) return [];

    const byIndex = {};
    for (let i = 0; i < unmasked.length; i++) {
      byIndex[unmasked[i].index] = unmasked[i];
    }

    const picked = [];
    const seen = new Set();
    function addIdx(idx) {
      if (byIndex[idx] && !seen.has(idx)) {
        seen.add(idx);
        picked.push(byIndex[idx]);
      }
    }

    if ((model.presetId === 'en-tired' || model.presetId === 'en-wide') && qi === 7) {
      if (model.presetId === 'en-wide') {
        addIdx(5);
        addIdx(1);
      } else {
        addIdx(1);
        addIdx(5);
      }
      addIdx(10);
    } else if (model.presetId === 'zh-xiaoming' && qi === 7) {
      addIdx(0);
      addIdx(2);
      addIdx(5);
    } else if (model.presetId === 'en-bank' && qi === 6) {
      addIdx(5);
      addIdx(1);
      addIdx(9);
    }

    const sortedByWeight = unmasked.slice().sort(function (a, b) {
      return b.weight - a.weight;
    });
    for (let i = 0; i < sortedByWeight.length && picked.length < 2; i++) {
      if (sortedByWeight[i].index !== qi || unmasked.length === 1) {
        addIdx(sortedByWeight[i].index);
      }
    }

    if (picked.length < 3 && unmasked.length >= 2) {
      const roles = model.roles || [];
      const contentContrast = unmasked
        .filter(function (c) {
          if (seen.has(c.index) || c.index === qi) return false;
          const r = roles[c.index] || '';
          return r.startsWith('noun') || r.startsWith('adj') || r.startsWith('verb');
        })
        .sort(function (a, b) {
          return a.similarityToOutput - b.similarityToOutput;
        });

      if (contentContrast.length > 0) {
        addIdx(contentContrast[0].index);
      } else {
        const lowest = unmasked
          .filter(function (c) {
            return !seen.has(c.index);
          })
          .sort(function (a, b) {
            return a.similarityToOutput - b.similarityToOutput;
          });
        if (lowest.length > 0) addIdx(lowest[0].index);
      }
    }

    picked.sort(function (a, b) {
      return b.similarityToOutput - a.similarityToOutput;
    });
    return picked.slice(0, 3);
  }

  function renderStep6(evaluation, pair, dark) {
    const qi = pair.queryIndex;
    const kj = pair.keyIndex;
    const qTok = escapeHtml(pair.queryToken.text);
    const headCol = getHeadColor(pair.head, dark);

    const unmaskedSorted = pair.contributions
      .filter(function (c) {
        return !c.masked;
      })
      .sort(function (a, b) {
        return b.weight - a.weight;
      });
    const topList = unmaskedSorted.slice(0, 4);
    const restList = unmaskedSorted.slice(4);
    let restWeight = 0;
    for (let i = 0; i < restList.length; i++) restWeight += restList[i].weight;

    let contribHtml = '';
    for (let i = 0; i < topList.length; i++) {
      const c = topList[i];
      const isKey = c.index === kj;
      const cls =
        'pipe-contrib-row' +
        (isKey ? ' is-key' : '') +
        (i === 0 ? ' is-top' : '');

      contribHtml +=
        '<button type="button" class="' + cls + '" data-action="pin-key" data-index="' + c.index + '">' +
        '<span class="pipe-contrib-weight" style="color:' + headCol + ';">' + (i > 0 ? '+ ' : '') + fmtPct(c.weight) + '</span>' +
        '<span class="pipe-contrib-tok" title="V(&quot;' + escapeHtml(c.token) + '&quot;) · cos=' + c.similarityToOutput.toFixed(2) + '">&times; V(&ldquo;' + escapeHtml(c.token) + '&rdquo;)</span>' +
        renderMiniVectorStrip(c.valueVec) +
        '</button>';
    }

    if (restList.length > 0) {
      contribHtml +=
        '<div class="pipe-contrib-rest">+ 其余 ' + restList.length + ' 个候选词 Value 向量合计占比 <strong>' + fmtPct(restWeight) + '</strong></div>';
    }

    const leftCol =
      '<div class="pipe-contrib-list">' +
      '<div class="pipe-sub-heading">' +
      '<span>Top-' + topList.length + ' Value 贡献项（按权重排序）</span>' +
      '<span class="pipe-sub-note">8维 V<sub>j</sub> 色彩条</span>' +
      '</div>' +
      contribHtml +
      '</div>';

    let maxAbs = 1.4;
    for (let d = 0; d < pair.outputVec.length; d++) {
      const a = Math.abs(pair.outputVec[d]);
      if (a > maxAbs) maxAbs = a;
    }

    const outCard = renderVectorCard({
      titleHtml: '最终输出向量 <span class="math"><span class="math-var">z</span><span class="math-sub">' + qi + '</span></span> &middot; &ldquo;' + qTok + '&rdquo;',
      subtitleHtml: 'z_' + qi + ' = Σ α_' + qi + 'j · v_j（融合上下文的 8 维新表示）',
      badgeHtml: '‖z‖=' + vecNorm(pair.outputVec).toFixed(2),
      accentColor: headCol,
      vector: pair.outputVec,
      maxAbs: maxAbs,
    });

    const simCandidates = pickSemanticComparisonCandidates(evaluation, pair);
    let simBarsHtml = '';
    for (let i = 0; i < simCandidates.length; i++) {
      const c = simCandidates[i];
      const sim = c.similarityToOutput;
      const barPct = clamp(Math.max(0, sim) * 100, 2, 100);
      const isLeader = i === 0;
      const fillCol = isLeader ? headCol : (dark ? '#64748B' : '#94A3B8');

      simBarsHtml +=
        '<div class="pipe-sim-row">' +
        '<span class="pipe-sim-tok">V(&ldquo;' + escapeHtml(c.token) + '&rdquo;)</span>' +
        '<div class="pipe-sim-track"><div class="pipe-sim-fill" style="width:' + barPct.toFixed(1) + '%;background:' + fillCol + ';"></div></div>' +
        '<span class="pipe-sim-val" style="color:' + (isLeader ? headCol : 'inherit') + ';">' + sim.toFixed(2) + '</span>' +
        '</div>';
    }

    let semanticTakeaway = '';
    if (simCandidates.length >= 2) {
      const topC = simCandidates[0];
      const cmpC = simCandidates[simCandidates.length - 1];
      semanticTakeaway =
        '输出向量 <strong>z<sub>' + qi + '</sub>(&ldquo;' + qTok + '&rdquo;)</strong> 与 ' +
        '<strong>V(&ldquo;' + escapeHtml(topC.token) + '&rdquo;)</strong> 余弦相似度达 <strong>' + topC.similarityToOutput.toFixed(2) + '</strong>' +
        '，显著高于 <strong>V(&ldquo;' + escapeHtml(cmpC.token) + '&rdquo;)</strong>（' + cmpC.similarityToOutput.toFixed(2) + '）——' +
        '直观证明自注意力已将 &ldquo;' + qTok + '&rdquo; 的语义重心拉向关键语境词。';
    } else if (simCandidates.length === 1) {
      const onlyC = simCandidates[0];
      semanticTakeaway =
        '当前仅存在 1 个可见词元（&ldquo;' + escapeHtml(onlyC.token) + '&rdquo;），输出向量 z<sub>' + qi + '</sub> 与其 Value 向量完全重合（相似度 ' + onlyC.similarityToOutput.toFixed(2) + '）。';
    }

    const calloutHtml =
      '<div class="pipe-semantic-callout">' +
      '<strong><span class="pipe-head-dot" style="background:' + headCol + ';margin-right:6px;"></span>语义重心解读（Output 与候选 Value 相似度）</strong>' +
      '<div class="pipe-sim-list">' + simBarsHtml + '</div>' +
      '<div>' + semanticTakeaway + '</div>' +
      '</div>';

    const rightCol = '<div class="pipe-output-right">' + outCard + calloutHtml + '</div>';

    return '<div class="pipe-output-layout">' + leftCol + rightCol + '</div>';
  }

  // =========================================================================
  // PipelineView Controller: mount(container, callbacks) & update(state)
  // =========================================================================

  let rootContainer = null;
  let stageEl = null;
  let stepButtons = [];
  let activeCallbacks = {};
  let lastState = null;
  let lastRenderKey = '';
  let localExemplarHead = 0;
  let boundClickHandler = null;

  function resolveIndex(primary, fallbackA, fallbackB, defaultIdx, N) {
    const candidates = [primary, fallbackA, fallbackB, defaultIdx, 0];
    for (let i = 0; i < candidates.length; i++) {
      const v = candidates[i];
      if (typeof v === 'number' && Number.isFinite(v)) {
        return clamp(Math.floor(v), 0, Math.max(0, N - 1));
      }
    }
    return 0;
  }

  function handleContainerClick(evt) {
    const target = evt.target && evt.target.closest
      ? evt.target.closest('.pipe-step-btn, [data-action]')
      : null;
    if (!target || !rootContainer || !rootContainer.contains(target)) return;

    if (target.classList.contains('pipe-step-btn')) {
      const stepNum = Number(target.getAttribute('data-step'));
      if (stepNum >= 1 && stepNum <= 6) {
        if (activeCallbacks && typeof activeCallbacks.onSelectStep === 'function') {
          activeCallbacks.onSelectStep(stepNum);
        } else if (lastState) {
          update(Object.assign({}, lastState, { activeStep: stepNum }));
        }
      }
      return;
    }

    const action = target.getAttribute('data-action');
    if (action === 'pin-query') {
      const idx = Number(target.getAttribute('data-index'));
      if (Number.isFinite(idx) && activeCallbacks && typeof activeCallbacks.onPinQuery === 'function') {
        activeCallbacks.onPinQuery(idx);
      }
    } else if (action === 'pin-key') {
      const idx = Number(target.getAttribute('data-index'));
      if (Number.isFinite(idx) && activeCallbacks && typeof activeCallbacks.onPinKey === 'function') {
        activeCallbacks.onPinKey(idx);
      }
    } else if (action === 'select-head') {
      const h = Number(target.getAttribute('data-head'));
      if (!Number.isFinite(h)) return;
      if (activeCallbacks && typeof activeCallbacks.onSelectHead === 'function') {
        activeCallbacks.onSelectHead(h);
      } else {
        localExemplarHead = clamp(h, 0, 3);
        lastRenderKey = '';
        if (lastState) update(lastState);
      }
    }
  }

  function mount(container, callbacks) {
    if (!container) return;
    ensureHelperStyles();

    if (rootContainer && boundClickHandler) {
      rootContainer.removeEventListener('click', boundClickHandler);
    }

    rootContainer = container;
    activeCallbacks = callbacks || {};
    lastRenderKey = '';
    localExemplarHead = 0;

    let stepperHtml = '';
    for (let i = 0; i < STEPS.length; i++) {
      const s = STEPS[i];
      if (i > 0) stepperHtml += renderArrowSvg();
      stepperHtml +=
        '<button type="button" class="pipe-step-btn" data-step="' + s.step + '" aria-pressed="false">' +
        '<div class="pipe-step-head">' +
        '<span class="pipe-step-num">' + s.step + '</span>' +
        '<span class="pipe-step-title">' + escapeHtml(s.title) + '</span>' +
        '</div>' +
        '<span class="pipe-step-math">' + escapeHtml(s.sub) + '</span>' +
        '</button>';
    }

    container.innerHTML =
      '<div class="pipe-root">' +
      '<div class="pipe-stepper" role="group" aria-label="Transformer 注意力六步计算流程">' +
      stepperHtml +
      '</div>' +
      '<div class="pipe-stage" aria-live="polite"></div>' +
      '</div>';

    stageEl = container.querySelector('.pipe-stage');
    stepButtons = Array.prototype.slice.call(container.querySelectorAll('.pipe-step-btn'));

    boundClickHandler = handleContainerClick;
    rootContainer.addEventListener('click', boundClickHandler);
  }

  function update(state) {
    if (!stageEl || !state || !state.evaluation) return;
    const Engine = AttnLab.Engine;
    if (!Engine || typeof Engine.inspectPair !== 'function') return;

    lastState = state;
    const evaluation = state.evaluation;
    const model = evaluation.model;
    const N = (model && model.tokens) ? model.tokens.length : 0;
    if (N === 0) return;

    const activeStep = clamp(Number(state.activeStep) || 1, 1, 6);
    const activeHead = state.activeHead !== undefined ? state.activeHead : 0;
    const effectiveHeadIdx =
      activeHead === 'all'
        ? clamp(localExemplarHead, 0, Engine.HEADS.length - 1)
        : clamp(Number(activeHead) || 0, 0, Engine.HEADS.length - 1);

    const qi = resolveIndex(
      state.activeQueryIndex,
      state.hoverQueryIndex,
      state.pinnedQueryIndex,
      model.defaultQueryIndex,
      N
    );
    const kj = resolveIndex(
      state.activeKeyIndex,
      state.hoverKeyIndex,
      state.pinnedKeyIndex,
      model.defaultKeyIndex,
      N
    );

    const dark = isDarkTheme(state);

    const renderKey = [
      model.rawText,
      activeStep,
      String(activeHead),
      effectiveHeadIdx,
      qi,
      kj,
      evaluation.temperature.toFixed(4),
      evaluation.causalMask ? '1' : '0',
      dark ? 'd' : 'l',
    ].join('|');

    for (let i = 0; i < stepButtons.length; i++) {
      const btn = stepButtons[i];
      const isAct = Number(btn.getAttribute('data-step')) === activeStep;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
    }

    if (renderKey === lastRenderKey) return;
    lastRenderKey = renderKey;

    const stepSpec = STEPS[activeStep - 1];
    const pair = Engine.inspectPair(evaluation, effectiveHeadIdx, qi, kj);
    const headCol = getHeadColor(pair.head, dark);

    const qText = escapeHtml(pair.queryToken.text);
    const kText = escapeHtml(pair.keyToken.text);
    let focusPillHtml = '';
    if (activeStep === 1 || activeStep === 2) {
      focusPillHtml =
        '<span class="pipe-focus-pill">Query：<strong>&ldquo;' + qText + '&rdquo;</strong> [pos ' + qi + ']</span>';
    } else {
      focusPillHtml =
        '<span class="pipe-focus-pill">' +
        '<span class="pipe-head-dot" style="background:' + headCol + ';"></span>' +
        escapeHtml(pair.head.name + ' · ' + pair.head.title) +
        ' &middot; Q:&ldquo;' + qText + '&rdquo;[' + qi + '] &rarr; K:&ldquo;' + kText + '&rdquo;[' + kj + ']' +
        '</span>';
    }

    const stageHeaderHtml =
      '<div class="pipe-stage-header">' +
      '<div>' +
      '<h3 class="pipe-stage-title">' +
      '<span>Step ' + stepSpec.step + ' &middot; ' + escapeHtml(stepSpec.stageTitle) + '</span>' +
      '<span class="pipe-region-badge">' + escapeHtml(stepSpec.regionBadge) + '</span>' +
      focusPillHtml +
      '</h3>' +
      '<p class="pipe-stage-desc">' + escapeHtml(stepSpec.explanation) + '</p>' +
      '</div>' +
      '<div class="pipe-stage-formula">' + stepSpec.formulaHtml + '</div>' +
      '</div>';

    const noticeHtml =
      activeStep >= 3
        ? renderAllHeadsNotice(activeHead, effectiveHeadIdx, dark)
        : '';

    let bodyHtml = '';
    if (activeStep === 1) {
      bodyHtml = renderStep1(evaluation, qi, kj);
    } else if (activeStep === 2) {
      bodyHtml = renderStep2(pair, dark);
    } else if (activeStep === 3) {
      bodyHtml = renderStep3(pair, dark);
    } else if (activeStep === 4) {
      bodyHtml = renderStep4(evaluation, pair, dark);
    } else if (activeStep === 5) {
      bodyHtml = renderStep5(evaluation, pair, dark);
    } else {
      bodyHtml = renderStep6(evaluation, pair, dark);
    }

    stageEl.innerHTML =
      stageHeaderHtml +
      '<div class="pipe-content">' + noticeHtml + bodyHtml + '</div>';
  }

  AttnLab.PipelineView = {
    mount: mount,
    update: update,
    STEPS: STEPS,
  };
})(typeof window !== 'undefined' ? window : globalThis);
