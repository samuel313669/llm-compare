/**
 * Transformer Self-Attention Interactive Lab — Multi-Head Attention Arcs View
 * Pure zero-dependency Vanilla JavaScript + SVG (ES6+).
 *
 * Exposes window.AttnLab.ArcsView = { mount(container, callbacks), update(state) }
 */
(function (global) {
  'use strict';

  const AttnLab = (global.AttnLab = global.AttnLab || {});
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const FALLBACK_STYLE_ID = 'attnlab-arcs-fallback-styles';
  const ALL_HEADS_MIN_WEIGHT = 0.025;

  const DEFAULT_HEADS = [
    {
      id: 0,
      name: 'Head 1',
      title: '指代消歧',
      color: '#4F46E5',
      darkColor: '#818CF8',
      rgb: [79, 70, 229],
      darkRgb: [129, 140, 248],
    },
    {
      id: 1,
      name: 'Head 2',
      title: '动宾语法',
      color: '#0D9488',
      darkColor: '#2DD4BF',
      rgb: [13, 148, 136],
      darkRgb: [45, 212, 191],
    },
    {
      id: 2,
      name: 'Head 3',
      title: '局部邻近词',
      color: '#D97706',
      darkColor: '#FBBF24',
      rgb: [217, 119, 6],
      darkRgb: [251, 191, 36],
    },
    {
      id: 3,
      name: 'Head 4',
      title: '全局语义',
      color: '#9333EA',
      darkColor: '#C084FC',
      rgb: [147, 51, 234],
      darkRgb: [192, 132, 252],
    },
  ];

  // =========================================================================
  // Zero-Specificity Fallback Styles (:where)
  // Any rule in styles.css cleanly takes precedence over these defaults.
  // =========================================================================

  function ensureFallbackStyles() {
    if (typeof document === 'undefined' || document.getElementById(FALLBACK_STYLE_ID)) {
      return;
    }
    const style = document.createElement('style');
    style.id = FALLBACK_STYLE_ID;
    style.textContent = [
      ':where(.arcs-root){display:flex;flex-direction:column;gap:12px;width:100%;box-sizing:border-box;color:var(--text-primary,#1E293B);}',
      ':where(.arcs-header){display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 14px;font-size:12.5px;line-height:1.4;}',
      ':where(.arcs-header-left){display:flex;flex-wrap:wrap;align-items:center;gap:8px;}',
      ':where(.arcs-header-right){display:flex;flex-wrap:wrap;align-items:center;gap:8px;}',
      ':where(.arcs-active-pill){display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;font-weight:600;background:var(--bg-subtle,rgba(79,70,229,0.08));border:1px solid var(--border-subtle,rgba(148,163,184,0.28));}',
      ':where(.arcs-active-dot){width:8px;height:8px;border-radius:50%;flex:none;}',
      ':where(.arcs-pair-readout){font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;color:var(--text-secondary,#475569);}',
      ':where(.arcs-causal-pill){display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:600;color:#B45309;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.32);}',
      ':where([data-theme="dark"] .arcs-causal-pill){color:#FCD34D;background:rgba(245,158,11,0.16);border-color:rgba(251,191,36,0.35);}',
      ':where(.arcs-legend-strip){display:inline-flex;flex-wrap:wrap;align-items:center;gap:10px;font-size:11.5px;color:var(--text-secondary,#475569);}',
      ':where(.arcs-legend-item){display:inline-flex;align-items:center;gap:4px;white-space:nowrap;}',
      ':where(.arcs-legend-swatch){width:8px;height:8px;border-radius:50%;display:inline-block;}',
      ':where(.arcs-scroll-viewport){width:100%;overflow-x:auto;overflow-y:visible;padding-bottom:4px;-webkit-overflow-scrolling:touch;}',
      ':where(.arcs-stage){display:flex;flex-direction:column;gap:0;width:100%;box-sizing:border-box;padding:10px 8px;border-radius:12px;background:var(--bg-canvas,rgba(248,250,252,0.7));border:1px solid var(--border-subtle,rgba(148,163,184,0.22));}',
      ':where([data-theme="dark"] .arcs-stage){background:var(--bg-canvas,rgba(15,23,42,0.45));border-color:var(--border-subtle,rgba(148,163,184,0.18));}',
      ':where(.arcs-row-meta){display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 2px;font-size:11px;font-weight:600;letter-spacing:0.02em;color:var(--text-muted,#64748B);}',
      ':where(.arcs-row-meta--top){margin-bottom:6px;}',
      ':where(.arcs-row-meta--bottom){margin-top:6px;}',
      ':where(.arcs-row-hint){font-weight:400;opacity:0.85;}',
      ':where(.arcs-query-row,.arcs-key-row){display:grid;gap:6px;width:100%;align-items:stretch;}',
      ':where(.arcs-svg-wrap){position:relative;width:100%;height:158px;min-height:132px;overflow:visible;user-select:none;}',
      ':where(.arcs-svg){display:block;width:100%;height:100%;overflow:visible;}',
      ':where(.arcs-path){fill:none;stroke-linecap:round;cursor:pointer;transition:stroke-opacity 140ms ease,stroke-width 140ms ease;}',
      ':where(.arcs-path.is-dimmed){transition:stroke-opacity 120ms ease;}',
      ':where(.arcs-blocked-line){fill:none;stroke-linecap:round;stroke-dasharray:4 4;pointer-events:none;}',
      ':where(.arcs-token-card){position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-width:0;padding:7px 4px;border-radius:9px;border:1.5px solid var(--border-subtle,rgba(148,163,184,0.32));background:var(--bg-card,#FFFFFF);color:var(--text-primary,#0F172A);font:inherit;cursor:pointer;text-align:center;outline:none;transition:transform 140ms ease,border-color 140ms ease,background-color 140ms ease,box-shadow 140ms ease,opacity 140ms ease;}',
      ':where([data-theme="dark"] .arcs-token-card){background:var(--bg-card,#1E293B);color:var(--text-primary,#F1F5F9);border-color:var(--border-subtle,rgba(148,163,184,0.22));}',
      ':where(.arcs-token-card:hover,.arcs-token-card:focus-visible){border-color:var(--head-color,#4F46E5);transform:translateY(-1px);box-shadow:0 4px 12px rgba(var(--head-rgb,79,70,229),0.16);}',
      ':where(.arcs-query-card.is-active){border-color:var(--head-color,#4F46E5);background:rgba(var(--head-rgb,79,70,229),0.12);box-shadow:0 0 0 2px rgba(var(--head-rgb,79,70,229),0.22);transform:translateY(-1px);}',
      ':where(.arcs-key-card.is-spotlit,.arcs-key-card.is-pinned){border-color:var(--head-color,#4F46E5);box-shadow:0 0 0 2px rgba(var(--head-rgb,79,70,229),0.24);}',
      ':where(.arcs-key-card.is-top-target){border-color:rgba(var(--head-rgb,79,70,229),0.68);}',
      ':where(.arcs-key-card.is-masked){opacity:0.56;border-style:dashed;background:repeating-linear-gradient(-45deg,rgba(148,163,184,0.08),rgba(148,163,184,0.08) 5px,transparent 5px,transparent 10px);}',
      ':where(.arcs-token-top-meta){display:flex;align-items:center;justify-content:center;gap:3px;width:100%;min-height:14px;}',
      ':where(.arcs-token-idx){font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10px;line-height:1;color:var(--text-muted,#64748B);}',
      ':where(.arcs-pin-badge){display:none;align-items:center;justify-content:center;width:13px;height:13px;color:var(--head-color,#4F46E5);}',
      ':where(.arcs-token-card.is-pinned .arcs-pin-badge){display:inline-flex;}',
      ':where(.arcs-token-text){display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:600;line-height:1.25;}',
      ':where(.arcs-token-weight){display:inline-flex;align-items:center;justify-content:center;padding:1px 5px;border-radius:999px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10.5px;font-weight:700;line-height:1.3;color:var(--text-secondary,#334155);background:rgba(148,163,184,0.12);white-space:nowrap;}',
      ':where([data-theme="dark"] .arcs-token-weight){color:var(--text-secondary,#CBD5E1);background:rgba(148,163,184,0.16);}',
      ':where(.arcs-key-card.is-high-weight .arcs-token-weight){color:var(--head-color,#4F46E5);background:rgba(var(--head-rgb,79,70,229),0.14);}',
      ':where(.arcs-key-card.is-masked .arcs-token-weight){font-size:9.5px;color:var(--text-muted,#64748B);background:rgba(148,163,184,0.14);}',
      ':where(.arcs-token-bar-track){width:82%;height:4px;border-radius:999px;background:rgba(148,163,184,0.18);overflow:hidden;}',
      ':where(.arcs-token-bar-fill){display:block;height:100%;width:0%;border-radius:999px;background:var(--head-color,#4F46E5);transition:width 160ms ease;}',
      ':where(.arcs-token-mini-bars){display:none;align-items:flex-end;justify-content:center;gap:3px;width:82%;height:18px;padding:1px 0;}',
      ':where(.arcs-root.is-all-mode .arcs-token-mini-bars){display:flex;}',
      ':where(.arcs-root.is-all-mode .arcs-token-bar-track){display:none;}',
      ':where(.arcs-mini-bar-col){flex:1;height:100%;display:flex;align-items:flex-end;border-radius:2px;background:rgba(148,163,184,0.16);overflow:hidden;}',
      ':where(.arcs-mini-bar-fill){width:100%;height:0%;border-radius:2px 2px 0 0;transition:height 160ms ease;}',
      ':where(.arcs-head-breakdown){display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;width:100%;}',
      '@media (max-width:960px){:where(.arcs-head-breakdown){grid-template-columns:repeat(2,minmax(0,1fr));}}',
      '@media (max-width:520px){:where(.arcs-head-breakdown){grid-template-columns:1fr;}}',
      ':where(.arcs-head-card){display:flex;flex-direction:column;gap:6px;padding:9px 10px;border-radius:10px;border:1.5px solid var(--border-subtle,rgba(148,163,184,0.26));background:var(--bg-card,#FFFFFF);color:inherit;text-align:left;font:inherit;cursor:pointer;outline:none;transition:border-color 140ms ease,box-shadow 140ms ease,transform 140ms ease,background-color 140ms ease;}',
      ':where([data-theme="dark"] .arcs-head-card){background:var(--bg-card,#1E293B);border-color:var(--border-subtle,rgba(148,163,184,0.2));}',
      ':where(.arcs-head-card:hover,.arcs-head-card:focus-visible){border-color:var(--card-head-color,#4F46E5);transform:translateY(-1px);box-shadow:0 4px 12px rgba(var(--card-head-rgb,79,70,229),0.14);}',
      ':where(.arcs-head-card.is-selected){border-color:var(--card-head-color,#4F46E5);background:rgba(var(--card-head-rgb,79,70,229),0.08);box-shadow:0 0 0 1px rgba(var(--card-head-rgb,79,70,229),0.24);}',
      ':where(.arcs-head-card-top){display:flex;align-items:center;justify-content:space-between;gap:6px;}',
      ':where(.arcs-head-card-title-wrap){display:flex;align-items:center;gap:4px;min-width:0;}',
      ':where(.arcs-head-card-dot){width:7px;height:7px;border-radius:50%;flex:none;background:var(--card-head-color,#4F46E5);}',
      ':where(.arcs-head-card-name){font-size:11.5px;font-weight:700;white-space:nowrap;}',
      ':where(.arcs-head-card-role){font-size:11px;color:var(--text-secondary,#475569);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      ':where(.arcs-head-card-entropy){font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:9.5px;color:var(--text-muted,#64748B);white-space:nowrap;}',
      ':where(.arcs-head-card-targets){display:flex;flex-direction:column;gap:4px;}',
      ':where(.arcs-head-target-row){display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 8px;font-size:11.5px;}',
      ':where(.arcs-head-target-token){font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      ':where(.arcs-head-target-pct){font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;font-weight:700;color:var(--card-head-color,#4F46E5);}',
      ':where(.arcs-head-target-track){grid-column:1/-1;height:4px;border-radius:999px;background:rgba(148,163,184,0.18);overflow:hidden;}',
      ':where(.arcs-head-target-fill){display:block;height:100%;border-radius:999px;background:var(--card-head-color,#4F46E5);transition:width 160ms ease;}',
    ].join('\n');
    document.head.appendChild(style);
  }

  // =========================================================================
  // Helpers
  // =========================================================================

  function createSvgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      const keys = Object.keys(attrs);
      for (let i = 0; i < keys.length; i++) {
        el.setAttribute(keys[i], String(attrs[keys[i]]));
      }
    }
    return el;
  }

  function createPinIconSvg() {
    const svg = createSvgEl('svg', {
      viewBox: '0 0 16 16',
      width: '12',
      height: '12',
      fill: 'currentColor',
      'aria-hidden': 'true',
    });
    const path = createSvgEl('path', {
      d: 'M9.828.722a.5.5 0 0 1 .354.146l4.95 4.95a.5.5 0 0 1 0 .707c-.48.48-1.072.588-1.503.588-.177 0-.335-.018-.46-.039l-3.134 3.134a5.927 5.927 0 0 1 .16 1.013c.046.702-.032 1.687-.72 2.375a.5.5 0 0 1-.707 0l-2.829-2.828-3.182 3.182c-.195.195-1.219.902-1.414.707-.195-.195.512-1.22.707-1.414l3.182-3.182-2.828-2.829a.5.5 0 0 1 0-.707c.688-.688 1.673-.767 2.375-.72a5.922 5.922 0 0 1 1.013.16l3.134-3.133a2.772 2.772 0 0 1-.04-.461c0-.43.108-1.022.589-1.503a.5.5 0 0 1 .353-.146z',
    });
    svg.appendChild(path);
    return svg;
  }

  function clamp(val, min, max) {
    return val < min ? min : (val > max ? max : val);
  }

  function formatPercent(weight) {
    const w = clamp(Number(weight) || 0, 0, 1);
    return (w * 100).toFixed(1) + '%';
  }

  function formatCompactPercent(weight) {
    const pct = clamp(Number(weight) || 0, 0, 1) * 100;
    return pct >= 99.95 ? '100%' : pct.toFixed(1) + '%';
  }

  function resolveTheme(state) {
    if (state && (state.theme === 'dark' || state.theme === 'light')) {
      return state.theme;
    }
    if (typeof document !== 'undefined') {
      const attr = document.documentElement.getAttribute('data-theme');
      if (attr === 'dark' || attr === 'light') return attr;
    }
    return 'light';
  }

  function getHeadColor(head, theme) {
    const h = head || DEFAULT_HEADS[0];
    return theme === 'dark' ? (h.darkColor || h.color) : h.color;
  }

  function getHeadRgb(head, theme) {
    const h = head || DEFAULT_HEADS[0];
    const rgb = theme === 'dark' ? (h.darkRgb || h.rgb) : h.rgb;
    return Array.isArray(rgb) ? rgb.join(',') : '79,70,229';
  }

  function normalizeIndex(val, maxLen) {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    if (!Number.isInteger(n) || n < 0 || n >= maxLen) return null;
    return n;
  }

  function getHeadsMeta(evaluation) {
    if (evaluation && Array.isArray(evaluation.headResults) && evaluation.headResults.length > 0) {
      return evaluation.headResults.map((hr, idx) => hr.head || DEFAULT_HEADS[idx] || DEFAULT_HEADS[0]);
    }
    if (AttnLab.Engine && Array.isArray(AttnLab.Engine.HEADS)) {
      return AttnLab.Engine.HEADS;
    }
    return DEFAULT_HEADS;
  }

  // =========================================================================
  // View Instance Factory (supports clean re-mount without leaking observers)
  // =========================================================================

  let activeInstance = null;

  function createArcsInstance(container, callbacks) {
    ensureFallbackStyles();

    const cb = callbacks || {};
    let currentState = null;
    let currentSentenceKey = '';
    let queryItems = [];
    let keyItems = [];
    let breakdownItems = [];
    let rafId = null;
    let resizeObserver = null;
    let destroyed = false;
    let lastSvgHoveredKey = null;
    let previewHeadIndex = null;

    // Clear container safely
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }

    // ---- Build static skeleton ----
    const rootEl = document.createElement('div');
    rootEl.className = 'arcs-root';

    // 1. Live summary header bar
    const headerEl = document.createElement('div');
    headerEl.className = 'arcs-header';

    const headerLeftEl = document.createElement('div');
    headerLeftEl.className = 'arcs-header-left';

    const activePillEl = document.createElement('span');
    activePillEl.className = 'arcs-active-pill';
    const activeDotEl = document.createElement('span');
    activeDotEl.className = 'arcs-active-dot';
    const activeLabelEl = document.createElement('span');
    activeLabelEl.className = 'arcs-active-label';
    activePillEl.appendChild(activeDotEl);
    activePillEl.appendChild(activeLabelEl);

    const pairReadoutEl = document.createElement('span');
    pairReadoutEl.className = 'arcs-pair-readout';

    headerLeftEl.appendChild(activePillEl);
    headerLeftEl.appendChild(pairReadoutEl);

    const headerRightEl = document.createElement('div');
    headerRightEl.className = 'arcs-header-right';

    const legendStripEl = document.createElement('div');
    legendStripEl.className = 'arcs-legend-strip';

    const causalPillEl = document.createElement('span');
    causalPillEl.className = 'arcs-causal-pill';
    causalPillEl.hidden = true;

    headerRightEl.appendChild(legendStripEl);
    headerRightEl.appendChild(causalPillEl);

    headerEl.appendChild(headerLeftEl);
    headerEl.appendChild(headerRightEl);
    rootEl.appendChild(headerEl);

    // 2. Scrollable dual-row + SVG arcs stage
    const scrollViewportEl = document.createElement('div');
    scrollViewportEl.className = 'arcs-scroll-viewport arcs-stage-scroll';

    const stageEl = document.createElement('div');
    stageEl.className = 'arcs-stage';
    stageEl.setAttribute('data-region', 'qkv');

    // Top row caption
    const topMetaEl = document.createElement('div');
    topMetaEl.className = 'arcs-row-meta arcs-row-meta--top';
    const topLabelEl = document.createElement('span');
    topLabelEl.className = 'arcs-row-label';
    topLabelEl.appendChild(document.createTextNode('Query 发起关注 · Q'));
    const topSubEl = document.createElement('sub');
    topSubEl.textContent = 'i';
    topLabelEl.appendChild(topSubEl);

    const topHintEl = document.createElement('span');
    topHintEl.className = 'arcs-row-hint';
    topHintEl.textContent = '悬停切换关注源 · 点击锁定';

    topMetaEl.appendChild(topLabelEl);
    topMetaEl.appendChild(topHintEl);
    stageEl.appendChild(topMetaEl);

    // Top row: Query tokens
    const queryRowEl = document.createElement('div');
    queryRowEl.className = 'arcs-query-row';
    queryRowEl.setAttribute('data-region', 'tokens');
    queryRowEl.setAttribute('role', 'group');
    queryRowEl.setAttribute('aria-label', 'Query 词元行');
    stageEl.appendChild(queryRowEl);

    // Middle SVG canvas
    const svgWrapEl = document.createElement('div');
    svgWrapEl.className = 'arcs-svg-wrap';
    svgWrapEl.setAttribute('data-region', 'softmax');

    const svgEl = createSvgEl('svg', {
      class: 'arcs-svg',
      role: 'img',
      'aria-label': '多头注意力贝塞尔连线图',
    });

    const maskedLayerEl = createSvgEl('g', { class: 'arcs-layer-masked' });
    const curvesLayerEl = createSvgEl('g', { class: 'arcs-layer-curves' });
    const spotlitLayerEl = createSvgEl('g', { class: 'arcs-layer-spotlit' });
    const nodesLayerEl = createSvgEl('g', { class: 'arcs-layer-nodes' });

    svgEl.appendChild(maskedLayerEl);
    svgEl.appendChild(curvesLayerEl);
    svgEl.appendChild(spotlitLayerEl);
    svgEl.appendChild(nodesLayerEl);
    svgWrapEl.appendChild(svgEl);
    stageEl.appendChild(svgWrapEl);

    // Bottom row: Key / Value tokens
    const keyRowEl = document.createElement('div');
    keyRowEl.className = 'arcs-key-row';
    keyRowEl.setAttribute('data-region', 'output');
    keyRowEl.setAttribute('role', 'group');
    keyRowEl.setAttribute('aria-label', 'Key/Value 目标词元行');
    stageEl.appendChild(keyRowEl);

    // Bottom row caption
    const bottomMetaEl = document.createElement('div');
    bottomMetaEl.className = 'arcs-row-meta arcs-row-meta--bottom';
    const bottomLabelEl = document.createElement('span');
    bottomLabelEl.className = 'arcs-row-label';
    bottomLabelEl.appendChild(document.createTextNode('Key/Value 被关注目标 · K'));
    const bottomSubK = document.createElement('sub');
    bottomSubK.textContent = 'j';
    bottomLabelEl.appendChild(bottomSubK);
    bottomLabelEl.appendChild(document.createTextNode(', V'));
    const bottomSubV = document.createElement('sub');
    bottomSubV.textContent = 'j';
    bottomLabelEl.appendChild(bottomSubV);

    const bottomHintEl = document.createElement('span');
    bottomHintEl.className = 'arcs-row-hint';
    bottomHintEl.textContent = '弧线粗细与透明度严格对应 Softmax 权重';

    bottomMetaEl.appendChild(bottomLabelEl);
    bottomMetaEl.appendChild(bottomHintEl);
    stageEl.appendChild(bottomMetaEl);

    scrollViewportEl.appendChild(stageEl);
    rootEl.appendChild(scrollViewportEl);

    // 3. Multi-Head Specialization Breakdown panel
    const breakdownEl = document.createElement('div');
    breakdownEl.className = 'arcs-head-breakdown';
    breakdownEl.setAttribute('role', 'region');
    breakdownEl.setAttribute('aria-label', '多头注意力分工对比');
    rootEl.appendChild(breakdownEl);

    container.appendChild(rootEl);

    // Build 4 reusable Head Breakdown cards once (updated in place on state change)
    buildBreakdownCards(DEFAULT_HEADS);

    // ---- Delegated SVG Path Interaction (flicker-free) ----
    function handleSvgMouseOver(e) {
      const target = e.target && e.target.closest ? e.target.closest('.arcs-path') : null;
      if (target) {
        const keyIdx = Number(target.getAttribute('data-to'));
        if (Number.isInteger(keyIdx) && keyIdx !== lastSvgHoveredKey) {
          lastSvgHoveredKey = keyIdx;
          if (typeof cb.onHoverKey === 'function') {
            cb.onHoverKey(keyIdx);
          }
        }
      } else if (lastSvgHoveredKey !== null) {
        lastSvgHoveredKey = null;
        if (typeof cb.onHoverKey === 'function') {
          cb.onHoverKey(null);
        }
      }
    }

    function handleSvgMouseLeave() {
      if (lastSvgHoveredKey !== null) {
        lastSvgHoveredKey = null;
        if (typeof cb.onHoverKey === 'function') {
          cb.onHoverKey(null);
        }
      }
    }

    function handleSvgClick(e) {
      const target = e.target && e.target.closest ? e.target.closest('.arcs-path') : null;
      if (target) {
        const keyIdx = Number(target.getAttribute('data-to'));
        if (Number.isInteger(keyIdx) && typeof cb.onPinKey === 'function') {
          cb.onPinKey(keyIdx);
        }
      }
    }

    svgEl.addEventListener('mouseover', handleSvgMouseOver);
    svgEl.addEventListener('mouseleave', handleSvgMouseLeave);
    svgEl.addEventListener('click', handleSvgClick);

    // ---- Resize Handling ----
    function scheduleGeometryRedraw() {
      if (destroyed || !currentState) return;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      rafId = requestAnimationFrame(function () {
        rafId = null;
        if (!destroyed && currentState) {
          drawSvgArcs(currentState);
        }
      });
    }

    function handleWindowResize() {
      scheduleGeometryRedraw();
    }

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(function () {
        scheduleGeometryRedraw();
      });
      resizeObserver.observe(svgWrapEl);
      resizeObserver.observe(stageEl);
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', handleWindowResize, { passive: true });
    }

    if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        scheduleGeometryRedraw();
      });
    }

    // ---- Build / Rebuild Token Cards ONLY When Tokens Change ----
    function rebuildTokenRows(tokens, tokenInfos) {
      const N = tokens.length;

      while (queryRowEl.firstChild) queryRowEl.removeChild(queryRowEl.firstChild);
      while (keyRowEl.firstChild) keyRowEl.removeChild(keyRowEl.firstChild);

      queryItems = [];
      keyItems = [];

      // Responsive minimum stage width so all 12 desktop tokens fit without scrolling, while mobile scrolls cleanly
      stageEl.style.minWidth = 'max(100%, ' + (N * 54) + 'px)';
      const gridCols = 'repeat(' + N + ', minmax(48px, 1fr))';
      queryRowEl.style.gridTemplateColumns = gridCols;
      keyRowEl.style.gridTemplateColumns = gridCols;

      for (let i = 0; i < N; i++) {
        const tokText = String(tokens[i]);
        const info = tokenInfos && tokenInfos[i] ? tokenInfos[i] : null;
        const roleSuffix = info && info.roleLabel ? ' · ' + info.roleLabel : '';

        // --- Query Card ---
        const qBtn = document.createElement('button');
        qBtn.type = 'button';
        qBtn.className = 'arcs-token-card arcs-query-card';
        qBtn.setAttribute('data-token-index', String(i));
        qBtn.setAttribute('aria-pressed', 'false');
        qBtn.setAttribute('tabindex', '0');
        qBtn.title = 'Query #' + i + ' "' + tokText + '"' + roleSuffix + '（点击锁定）';

        const qTopMeta = document.createElement('span');
        qTopMeta.className = 'arcs-token-top-meta';

        const qIdxEl = document.createElement('span');
        qIdxEl.className = 'arcs-token-idx';
        qIdxEl.textContent = '#' + i;

        const qPinEl = document.createElement('span');
        qPinEl.className = 'arcs-pin-badge';
        qPinEl.setAttribute('aria-hidden', 'true');
        qPinEl.title = '已锁定为当前 Query';
        qPinEl.appendChild(createPinIconSvg());

        qTopMeta.appendChild(qIdxEl);
        qTopMeta.appendChild(qPinEl);

        const qTextEl = document.createElement('span');
        qTextEl.className = 'arcs-token-text';
        qTextEl.textContent = tokText;

        qBtn.appendChild(qTopMeta);
        qBtn.appendChild(qTextEl);

        (function (idx) {
          let kbFocused = false;
          qBtn.addEventListener('mouseenter', function () {
            if (typeof cb.onHoverQuery === 'function') cb.onHoverQuery(idx);
          });
          qBtn.addEventListener('mouseleave', function () {
            if (typeof cb.onHoverQuery === 'function') cb.onHoverQuery(null);
          });
          qBtn.addEventListener('click', function () {
            if (typeof cb.onPinQuery === 'function') cb.onPinQuery(idx);
          });
          qBtn.addEventListener('focus', function () {
            try {
              if (qBtn.matches(':focus-visible')) {
                kbFocused = true;
                if (typeof cb.onHoverQuery === 'function') cb.onHoverQuery(idx);
              }
            } catch (_) {
              // ignore unsupported selector
            }
          });
          qBtn.addEventListener('blur', function () {
            if (kbFocused) {
              kbFocused = false;
              if (typeof cb.onHoverQuery === 'function') cb.onHoverQuery(null);
            }
          });
        })(i);

        queryRowEl.appendChild(qBtn);
        queryItems.push({
          card: qBtn,
          idxEl: qIdxEl,
          pinEl: qPinEl,
          textEl: qTextEl,
        });

        // --- Key / Value Card ---
        const kBtn = document.createElement('button');
        kBtn.type = 'button';
        kBtn.className = 'arcs-token-card arcs-key-card';
        kBtn.setAttribute('data-key-index', String(i));
        kBtn.setAttribute('data-token-index', String(i));
        kBtn.setAttribute('data-weight', '0.0000');
        kBtn.setAttribute('aria-pressed', 'false');
        kBtn.setAttribute('tabindex', '0');

        const kTextEl = document.createElement('span');
        kTextEl.className = 'arcs-token-text';
        kTextEl.textContent = tokText;

        const kWeightEl = document.createElement('span');
        kWeightEl.className = 'arcs-token-weight';
        kWeightEl.textContent = '0.0%';

        // Single-head compact progress bar
        const kBarTrack = document.createElement('span');
        kBarTrack.className = 'arcs-token-bar-track';
        kBarTrack.setAttribute('aria-hidden', 'true');
        const kBarFill = document.createElement('span');
        kBarFill.className = 'arcs-token-bar-fill';
        kBarTrack.appendChild(kBarFill);

        // All-heads 4-color mini vertical bars
        const kMiniBars = document.createElement('span');
        kMiniBars.className = 'arcs-token-mini-bars';
        kMiniBars.setAttribute('aria-hidden', 'true');
        const miniFills = [];
        for (let h = 0; h < 4; h++) {
          const col = document.createElement('span');
          col.className = 'arcs-mini-bar-col';
          col.setAttribute('data-head', String(h));
          const fill = document.createElement('span');
          fill.className = 'arcs-mini-bar-fill';
          fill.setAttribute('data-head', String(h));
          col.appendChild(fill);
          kMiniBars.appendChild(col);
          miniFills.push({ col: col, fill: fill });
        }

        const kBottomMeta = document.createElement('span');
        kBottomMeta.className = 'arcs-token-top-meta';

        const kIdxEl = document.createElement('span');
        kIdxEl.className = 'arcs-token-idx';
        kIdxEl.textContent = '#' + i;

        const kPinEl = document.createElement('span');
        kPinEl.className = 'arcs-pin-badge';
        kPinEl.setAttribute('aria-hidden', 'true');
        kPinEl.title = '已锁定为对比 Key';
        kPinEl.appendChild(createPinIconSvg());

        kBottomMeta.appendChild(kIdxEl);
        kBottomMeta.appendChild(kPinEl);

        kBtn.appendChild(kTextEl);
        kBtn.appendChild(kWeightEl);
        kBtn.appendChild(kBarTrack);
        kBtn.appendChild(kMiniBars);
        kBtn.appendChild(kBottomMeta);

        (function (idx) {
          let kbFocused = false;
          kBtn.addEventListener('mouseenter', function () {
            if (typeof cb.onHoverKey === 'function') cb.onHoverKey(idx);
          });
          kBtn.addEventListener('mouseleave', function () {
            if (typeof cb.onHoverKey === 'function') cb.onHoverKey(null);
          });
          kBtn.addEventListener('click', function () {
            if (typeof cb.onPinKey === 'function') cb.onPinKey(idx);
          });
          kBtn.addEventListener('focus', function () {
            try {
              if (kBtn.matches(':focus-visible')) {
                kbFocused = true;
                if (typeof cb.onHoverKey === 'function') cb.onHoverKey(idx);
              }
            } catch (_) {
              // ignore
            }
          });
          kBtn.addEventListener('blur', function () {
            if (kbFocused) {
              kbFocused = false;
              if (typeof cb.onHoverKey === 'function') cb.onHoverKey(null);
            }
          });
        })(i);

        keyRowEl.appendChild(kBtn);
        keyItems.push({
          card: kBtn,
          textEl: kTextEl,
          weightEl: kWeightEl,
          barFillEl: kBarFill,
          miniBarsEl: kMiniBars,
          miniFills: miniFills,
          idxEl: kIdxEl,
          pinEl: kPinEl,
        });
      }
    }

    // ---- Build Static 4-Head Breakdown Cards (Updated In Place) ----
    function buildBreakdownCards(heads) {
      while (breakdownEl.firstChild) breakdownEl.removeChild(breakdownEl.firstChild);
      breakdownItems = [];

      for (let h = 0; h < heads.length; h++) {
        const head = heads[h];
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'arcs-head-card arcs-breakdown-card';
        card.setAttribute('data-head-index', String(h));
        card.setAttribute('aria-pressed', 'false');

        const topRow = document.createElement('div');
        topRow.className = 'arcs-head-card-top';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'arcs-head-card-title-wrap';

        const dotEl = document.createElement('span');
        dotEl.className = 'arcs-head-card-dot';

        const nameEl = document.createElement('span');
        nameEl.className = 'arcs-head-card-name';
        nameEl.textContent = head.name;

        const roleEl = document.createElement('span');
        roleEl.className = 'arcs-head-card-role';
        roleEl.textContent = head.title;

        titleWrap.appendChild(dotEl);
        titleWrap.appendChild(nameEl);
        titleWrap.appendChild(roleEl);

        const entropyEl = document.createElement('span');
        entropyEl.className = 'arcs-head-card-entropy';
        entropyEl.title = '当前 Query 在此注意力头上的香农熵（bits）';

        topRow.appendChild(titleWrap);
        topRow.appendChild(entropyEl);

        const targetsWrap = document.createElement('div');
        targetsWrap.className = 'arcs-head-card-targets';

        const rows = [];
        for (let r = 0; r < 2; r++) {
          const rowEl = document.createElement('div');
          rowEl.className = 'arcs-head-target-row';

          const tokEl = document.createElement('span');
          tokEl.className = 'arcs-head-target-token';

          const pctEl = document.createElement('span');
          pctEl.className = 'arcs-head-target-pct';

          const trackEl = document.createElement('span');
          trackEl.className = 'arcs-head-target-track';
          const fillEl = document.createElement('span');
          fillEl.className = 'arcs-head-target-fill';
          trackEl.appendChild(fillEl);

          rowEl.appendChild(tokEl);
          rowEl.appendChild(pctEl);
          rowEl.appendChild(trackEl);
          targetsWrap.appendChild(rowEl);
          rows.push({ rowEl: rowEl, tokEl: tokEl, pctEl: pctEl, fillEl: fillEl });
        }

        card.appendChild(topRow);
        card.appendChild(targetsWrap);

        (function (headIdx) {
          card.addEventListener('click', function () {
            previewHeadIndex = null;
            if (typeof cb.onSelectHead === 'function') {
              cb.onSelectHead(headIdx);
            }
          });
          card.addEventListener('mouseenter', function () {
            if (currentState && currentState.activeHead === 'all') {
              previewHeadIndex = headIdx;
              drawSvgArcs(currentState);
            }
          });
          card.addEventListener('mouseleave', function () {
            if (previewHeadIndex !== null) {
              previewHeadIndex = null;
              if (currentState) drawSvgArcs(currentState);
            }
          });
        })(h);

        breakdownEl.appendChild(card);
        breakdownItems.push({
          card: card,
          dotEl: dotEl,
          nameEl: nameEl,
          roleEl: roleEl,
          entropyEl: entropyEl,
          rows: rows,
        });
      }
    }

    // ---- Update Header Readout & Legend ----
    function updateHeader(norm) {
      const { evaluation, heads, tokens, activeHead, activeQueryIndex, hoveredKeyIndex, causalMask, theme } = norm;
      const isAll = activeHead === 'all';
      const queryTok = tokens[activeQueryIndex];

      if (isAll) {
        activeDotEl.style.background = 'conic-gradient(' +
          heads.map(function (h) { return getHeadColor(h, theme); }).join(', ') + ')';
        activeLabelEl.textContent = '全部 4 头合并 · Query #' + activeQueryIndex + ' "' + queryTok + '"';
      } else {
        const head = heads[activeHead];
        activeDotEl.style.background = getHeadColor(head, theme);
        activeLabelEl.textContent = head.name + ' ' + head.title + ' · Query #' + activeQueryIndex + ' "' + queryTok + '"';
      }

      // Live pair readout (hovered key or top attended key)
      const weightsRow = isAll
        ? evaluation.combinedWeights[activeQueryIndex]
        : evaluation.headResults[activeHead].weights[activeQueryIndex];

      let targetIdx = hoveredKeyIndex;
      let prefix = '当前焦点 ';
      if (targetIdx === null) {
        prefix = isAll ? '综合最强 ' : '最高权重 ';
        let bestW = -1;
        targetIdx = 0;
        for (let j = 0; j < tokens.length; j++) {
          if (causalMask && j > activeQueryIndex) continue;
          if (weightsRow[j] > bestW) {
            bestW = weightsRow[j];
            targetIdx = j;
          }
        }
      }

      if (causalMask && targetIdx > activeQueryIndex) {
        pairReadoutEl.textContent = prefix + '"' + queryTok + '" → "' + tokens[targetIdx] + '"：-∞ → 0%（未来词已遮蔽）';
      } else {
        const w = weightsRow[targetIdx] || 0;
        pairReadoutEl.textContent = prefix + '"' + queryTok + '" → "' + tokens[targetIdx] + '"：' + formatPercent(w);
      }

      // Rebuild compact legend strip only when mode/theme changes
      const legendKey = (isAll ? 'all' : String(activeHead)) + ':' + theme;
      if (legendStripEl.getAttribute('data-legend-key') !== legendKey) {
        legendStripEl.setAttribute('data-legend-key', legendKey);
        while (legendStripEl.firstChild) legendStripEl.removeChild(legendStripEl.firstChild);

        if (isAll) {
          for (let h = 0; h < heads.length; h++) {
            const item = document.createElement('span');
            item.className = 'arcs-legend-item';
            const swatch = document.createElement('span');
            swatch.className = 'arcs-legend-swatch';
            swatch.style.backgroundColor = getHeadColor(heads[h], theme);
            item.appendChild(swatch);
            item.appendChild(document.createTextNode(heads[h].name + ' ' + heads[h].title));
            legendStripEl.appendChild(item);
          }
        }
      }
      legendStripEl.hidden = !isAll;

      // Causal Mask indicator pill
      if (causalMask) {
        const maskedCount = Math.max(0, tokens.length - 1 - activeQueryIndex);
        causalPillEl.hidden = false;
        causalPillEl.textContent = maskedCount > 0
          ? 'GPT 因果掩码 · 已遮蔽右侧 ' + maskedCount + ' 个未来词'
          : 'GPT 因果掩码 · 句末位置可回望全部前文';
      } else {
        causalPillEl.hidden = true;
      }
    }

    // ---- Update Query & Key Cards In Place ----
    function updateTokenCards(norm) {
      const {
        evaluation,
        heads,
        tokens,
        tokenInfos,
        activeHead,
        activeQueryIndex,
        pinnedQueryIndex,
        hoveredKeyIndex,
        pinnedKeyIndex,
        causalMask,
        theme,
      } = norm;

      const N = tokens.length;
      const isAll = activeHead === 'all';
      const activeHeadMeta = isAll ? heads[0] : heads[activeHead];
      const activeHeadColor = getHeadColor(activeHeadMeta, theme);
      const activeHeadRgb = getHeadRgb(activeHeadMeta, theme);

      rootEl.classList.toggle('is-all-mode', isAll);
      rootEl.classList.toggle('is-causal-mask', causalMask);
      rootEl.style.setProperty('--active-head-color', activeHeadColor);
      rootEl.style.setProperty('--active-head-rgb', activeHeadRgb);

      // Update Query Cards
      for (let i = 0; i < N; i++) {
        const item = queryItems[i];
        const isActive = i === activeQueryIndex;
        const isPinned = pinnedQueryIndex !== null && i === pinnedQueryIndex;

        item.card.classList.toggle('is-active', isActive);
        item.card.classList.toggle('is-pinned', isPinned);
        item.card.setAttribute('aria-pressed', String(isPinned));
        item.card.style.setProperty('--head-color', activeHeadColor);
        item.card.style.setProperty('--head-rgb', activeHeadRgb);
      }

      // Compute active row weights & find top target
      const rowWeights = isAll
        ? evaluation.combinedWeights[activeQueryIndex]
        : evaluation.headResults[activeHead].weights[activeQueryIndex];

      let maxWeight = -1;
      let topIdx = -1;
      for (let j = 0; j < N; j++) {
        if (causalMask && j > activeQueryIndex) continue;
        if (rowWeights[j] > maxWeight) {
          maxWeight = rowWeights[j];
          topIdx = j;
        }
      }

      // Update Key / Value Cards
      for (let j = 0; j < N; j++) {
        const item = keyItems[j];
        const isMasked = causalMask && j > activeQueryIndex;
        const w = isMasked ? 0 : (rowWeights[j] || 0);
        const isSpotlit = hoveredKeyIndex !== null && j === hoveredKeyIndex;
        const isPinned = pinnedKeyIndex !== null && j === pinnedKeyIndex;
        const isTop = !isMasked && j === topIdx && w > 0.01;
        const isHigh = !isMasked && w >= 0.18;

        // Pick dominant head color for this key in All-Heads mode
        let cardHead = activeHeadMeta;
        if (isAll && !isMasked) {
          const domH = evaluation.dominantHead && evaluation.dominantHead[activeQueryIndex]
            ? evaluation.dominantHead[activeQueryIndex][j]
            : 0;
          if (domH >= 0 && heads[domH]) {
            cardHead = heads[domH];
          }
        }
        const cardColor = getHeadColor(cardHead, theme);
        const cardRgb = getHeadRgb(cardHead, theme);

        item.card.classList.toggle('is-masked', isMasked);
        item.card.classList.toggle('is-spotlit', isSpotlit);
        item.card.classList.toggle('is-pinned', isPinned);
        item.card.classList.toggle('is-top-target', isTop);
        item.card.classList.toggle('is-high-weight', isHigh);
        item.card.setAttribute('aria-pressed', String(isPinned));
        item.card.setAttribute('data-weight', w.toFixed(4));
        item.card.setAttribute('data-masked', isMasked ? 'true' : 'false');

        item.card.style.setProperty('--weight', w.toFixed(4));
        item.card.style.setProperty('--head-color', cardColor);
        item.card.style.setProperty('--head-rgb', cardRgb);

        // Subtle live background heatmap tint proportional to attention weight
        if (isMasked) {
          item.card.style.backgroundColor = '';
        } else {
          const alpha = (theme === 'dark' ? 0.30 : 0.18) * Math.pow(w, 0.85);
          item.card.style.backgroundColor = alpha > 0.008
            ? 'rgba(' + cardRgb + ',' + alpha.toFixed(3) + ')'
            : '';
        }

        // Real-time percentage badge
        item.weightEl.textContent = isMasked ? '-∞ → 0%' : formatPercent(w);

        // Single-head bar fill
        item.barFillEl.style.width = isMasked ? '0%' : (clamp(w, 0, 1) * 100).toFixed(1) + '%';
        item.barFillEl.style.backgroundColor = cardColor;

        // 4-color mini bars (visible in All-Heads mode)
        const headSummaryParts = [];
        for (let h = 0; h < item.miniFills.length; h++) {
          const hr = evaluation.headResults[h];
          const hMeta = heads[h] || DEFAULT_HEADS[h];
          const hColor = getHeadColor(hMeta, theme);
          const hw = (!isMasked && hr && hr.weights[activeQueryIndex])
            ? (hr.weights[activeQueryIndex][j] || 0)
            : 0;
          const pct = clamp(hw, 0, 1) * 100;
          const barHeight = isMasked || hw <= 0.004 ? '0%' : Math.max(10, pct).toFixed(1) + '%';

          item.miniFills[h].fill.style.height = barHeight;
          item.miniFills[h].fill.style.backgroundColor = hColor;
          item.miniFills[h].col.title = hMeta.name + ' ' + hMeta.title + ': ' + (isMasked ? '-∞ → 0%' : formatPercent(hw));
          headSummaryParts.push(hMeta.name + ' ' + formatCompactPercent(hw));
        }

        const info = tokenInfos && tokenInfos[j] ? tokenInfos[j] : null;
        const rolePart = info && info.roleLabel ? ' · ' + info.roleLabel : '';
        if (isMasked) {
          item.card.title = 'Key #' + j + ' "' + tokens[j] + '"' + rolePart + ' · 因果掩码遮蔽 (-∞ → 0%)';
        } else if (isAll) {
          item.card.title = 'Key #' + j + ' "' + tokens[j] + '"' + rolePart + ' · 4头均值 ' + formatPercent(w) + ' (' + headSummaryParts.join(' | ') + ')';
        } else {
          item.card.title = '"' + tokens[activeQueryIndex] + '" → "' + tokens[j] + '": ' + formatPercent(w) + rolePart;
        }
      }
    }

    // ---- Update Multi-Head Specialization Breakdown Panel ----
    function updateBreakdown(norm) {
      const { evaluation, heads, tokens, activeHead, activeQueryIndex, causalMask, theme } = norm;
      const isAll = activeHead === 'all';

      breakdownEl.classList.toggle('is-all-mode', isAll);

      for (let h = 0; h < breakdownItems.length && h < evaluation.headResults.length; h++) {
        const item = breakdownItems[h];
        const hr = evaluation.headResults[h];
        const head = heads[h] || DEFAULT_HEADS[h];
        const color = getHeadColor(head, theme);
        const rgb = getHeadRgb(head, theme);
        const isSelected = !isAll && activeHead === h;

        item.card.classList.toggle('is-selected', isSelected);
        item.card.setAttribute('aria-pressed', String(isSelected));
        item.card.style.setProperty('--card-head-color', color);
        item.card.style.setProperty('--card-head-rgb', rgb);
        item.card.title = '点击切换至 ' + head.name + '（' + head.title + '）' + (head.description ? ' — ' + head.description : '');

        item.dotEl.style.backgroundColor = color;
        item.nameEl.textContent = head.name;
        item.roleEl.textContent = head.title;

        const entropy = hr.entropies && Number.isFinite(hr.entropies[activeQueryIndex])
          ? hr.entropies[activeQueryIndex]
          : 0;
        item.entropyEl.textContent = 'H=' + entropy.toFixed(2);

        // Rank unmasked tokens for this head on activeQueryIndex
        const weights = hr.weights[activeQueryIndex] || [];
        const ranked = [];
        for (let j = 0; j < tokens.length; j++) {
          if (causalMask && j > activeQueryIndex) continue;
          ranked.push({ idx: j, tok: tokens[j], w: weights[j] || 0 });
        }
        ranked.sort(function (a, b) {
          return b.w - a.w;
        });

        const topTwo = ranked.slice(0, 2);
        for (let r = 0; r < item.rows.length; r++) {
          const rowRef = item.rows[r];
          if (r < topTwo.length) {
            const entry = topTwo[r];
            rowRef.rowEl.hidden = false;
            rowRef.tokEl.textContent = '#' + entry.idx + ' ' + entry.tok;
            rowRef.pctEl.textContent = formatCompactPercent(entry.w);
            rowRef.fillEl.style.width = (clamp(entry.w, 0, 1) * 100).toFixed(1) + '%';
            rowRef.fillEl.style.backgroundColor = color;
          } else {
            rowRef.rowEl.hidden = true;
          }
        }
      }
    }

    // ---- Measure Exact DOM Anchors & Render SVG Cubic Bézier Curves ----
    function measureGeometry(N) {
      const wrapRect = svgWrapEl.getBoundingClientRect();
      let width = wrapRect.width;
      let height = wrapRect.height;

      const hasDomLayout = width > 10 && height > 10 && queryItems.length === N && keyItems.length === N;
      if (!hasDomLayout) {
        width = Math.max(600, N * 66);
        height = Math.max(148, height || 158);
        const fallbackQueryX = new Array(N);
        const fallbackKeyX = new Array(N);
        for (let i = 0; i < N; i++) {
          const cx = ((i + 0.5) / Math.max(1, N)) * width;
          fallbackQueryX[i] = cx;
          fallbackKeyX[i] = cx;
        }
        return { width: width, height: height, queryX: fallbackQueryX, keyX: fallbackKeyX };
      }

      const queryX = new Array(N);
      const keyX = new Array(N);
      for (let i = 0; i < N; i++) {
        const qRect = queryItems[i].card.getBoundingClientRect();
        const kRect = keyItems[i].card.getBoundingClientRect();
        queryX[i] = (qRect.left + qRect.width * 0.5) - wrapRect.left;
        keyX[i] = (kRect.left + kRect.width * 0.5) - wrapRect.left;
      }
      return { width: width, height: height, queryX: queryX, keyX: keyX };
    }

    function clearSvgGroup(g) {
      while (g.firstChild) g.removeChild(g.firstChild);
    }

    function makeBezierD(x1, y1, x2, y2) {
      const dy = y2 - y1;
      const cy1 = y1 + dy * 0.48;
      const cy2 = y2 - dy * 0.48;
      return (
        'M ' + x1.toFixed(1) + ',' + y1.toFixed(1) +
        ' C ' + x1.toFixed(1) + ',' + cy1.toFixed(1) +
        ' ' + x2.toFixed(1) + ',' + cy2.toFixed(1) +
        ' ' + x2.toFixed(1) + ',' + y2.toFixed(1)
      );
    }

    function drawSvgArcs(norm) {
      const {
        evaluation,
        heads,
        tokens,
        activeHead,
        activeQueryIndex,
        hoveredKeyIndex,
        causalMask,
        theme,
      } = norm;

      const N = tokens.length;
      const geom = measureGeometry(N);
      const width = geom.width;
      const height = geom.height;

      svgEl.setAttribute('viewBox', '0 0 ' + width.toFixed(1) + ' ' + height.toFixed(1));

      clearSvgGroup(maskedLayerEl);
      clearSvgGroup(curvesLayerEl);
      clearSvgGroup(spotlitLayerEl);
      clearSvgGroup(nodesLayerEl);

      const y1 = 4;
      const y2 = height - 4;
      const qx = geom.queryX[activeQueryIndex];
      const queryTok = tokens[activeQueryIndex];
      const isAll = activeHead === 'all';
      const hasHoveredKey = hoveredKeyIndex !== null;

      // Optional dashed blocked indicator ONLY when hovering a causally masked key card
      if (causalMask && hasHoveredKey && hoveredKeyIndex > activeQueryIndex) {
        const kxMasked = geom.keyX[hoveredKeyIndex];
        const blockedD = makeBezierD(qx, y1, kxMasked, y2);
        const blockedColor = theme === 'dark' ? '#94A3B8' : '#64748B';
        const blockedPath = createSvgEl('path', {
          class: 'arcs-blocked-line',
          d: blockedD,
          stroke: blockedColor,
          'stroke-width': '1.6',
          'stroke-opacity': '0.55',
        });
        maskedLayerEl.appendChild(blockedPath);

        const midX = (qx + kxMasked) * 0.5;
        const midY = (y1 + y2) * 0.5;
        const pillBg = createSvgEl('rect', {
          x: (midX - 30).toFixed(1),
          y: (midY - 10).toFixed(1),
          width: '60',
          height: '20',
          rx: '10',
          fill: theme === 'dark' ? '#1E293B' : '#F8FAFC',
          stroke: blockedColor,
          'stroke-width': '1',
          'stroke-dasharray': '3 2',
        });
        const pillText = createSvgEl('text', {
          x: midX.toFixed(1),
          y: (midY + 3.5).toFixed(1),
          'text-anchor': 'middle',
          'font-size': '10',
          'font-weight': '700',
          'font-family': 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          fill: blockedColor,
        });
        pillText.textContent = '-∞ 遮蔽';
        maskedLayerEl.appendChild(pillBg);
        maskedLayerEl.appendChild(pillText);
      }

      // Collect curve descriptors and paint weak-to-strong so high weights layer cleanly on top
      const descriptors = [];

      if (!isAll) {
        const hr = evaluation.headResults[activeHead];
        const head = heads[activeHead] || DEFAULT_HEADS[0];
        const strokeColor = getHeadColor(head, theme);
        const headRgb = getHeadRgb(head, theme);
        const weights = hr.weights[activeQueryIndex];

        for (let j = 0; j < N; j++) {
          if (causalMask && j > activeQueryIndex) continue;

          const w = clamp(weights[j] || 0, 0, 1);
          const baseWidth = Math.min(11.5, 1.0 + 10.5 * w);
          const baseOpacity = Math.min(1, 0.06 + 0.94 * Math.pow(w, 0.72));
          const isSpotlit = hasHoveredKey && j === hoveredKeyIndex;
          const isDimmed = hasHoveredKey && j !== hoveredKeyIndex;

          descriptors.push({
            headIndex: activeHead,
            keyIndex: j,
            weight: w,
            x1: clamp(qx, 4, width - 4),
            x2: clamp(geom.keyX[j], 4, width - 4),
            strokeColor: strokeColor,
            headRgb: headRgb,
            strokeWidth: isSpotlit ? Math.min(13.0, baseWidth + 1.8) : baseWidth,
            strokeOpacity: isSpotlit
              ? Math.max(0.88, Math.min(1, baseOpacity + 0.22))
              : (isDimmed ? Math.max(0.03, baseOpacity * 0.22) : baseOpacity),
            isSpotlit: isSpotlit,
            isDimmed: isDimmed,
            tooltip: '"' + queryTok + '" → "' + tokens[j] + '": ' + formatPercent(w),
          });
        }
      } else {
        // All-Heads Merged Mode: layered color-coded curves for all 4 heads with horizontal fan-out
        const numHeads = evaluation.headResults.length;
        const centerShift = (numHeads - 1) * 0.5; // 1.5 for 4 heads

        for (let h = 0; h < numHeads; h++) {
          const hr = evaluation.headResults[h];
          const head = heads[h] || DEFAULT_HEADS[h];
          const strokeColor = getHeadColor(head, theme);
          const headRgb = getHeadRgb(head, theme);
          const weights = hr.weights[activeQueryIndex];
          const xOffset = (h - centerShift) * 4.5;

          for (let j = 0; j < N; j++) {
            if (causalMask && j > activeQueryIndex) continue;

            const w = clamp(weights[j] || 0, 0, 1);
            const isKeyHovered = hasHoveredKey && j === hoveredKeyIndex;
            const isHeadPreviewed = previewHeadIndex !== null && h === previewHeadIndex;

            // Skip tiny curves (< 2.5%) for crisp visual clarity unless hovered or previewed
            if (w < ALL_HEADS_MIN_WEIGHT && !isKeyHovered && !isHeadPreviewed) {
              continue;
            }

            const baseWidth = Math.min(9.5, 0.9 + 8.5 * w);
            const baseOpacity = Math.min(0.96, 0.08 + 0.88 * Math.pow(w, 0.72));

            let isSpotlit = false;
            let isDimmed = false;
            if (hasHoveredKey) {
              isSpotlit = isKeyHovered;
              isDimmed = !isKeyHovered;
            } else if (previewHeadIndex !== null) {
              isSpotlit = isHeadPreviewed && w >= ALL_HEADS_MIN_WEIGHT;
              isDimmed = !isHeadPreviewed;
            }

            descriptors.push({
              headIndex: h,
              keyIndex: j,
              weight: w,
              x1: clamp(qx + xOffset, 4, width - 4),
              x2: clamp(geom.keyX[j] + xOffset, 4, width - 4),
              strokeColor: strokeColor,
              headRgb: headRgb,
              strokeWidth: isSpotlit ? Math.min(11.0, baseWidth + 1.4) : baseWidth,
              strokeOpacity: isSpotlit
                ? Math.max(0.85, Math.min(1, baseOpacity + 0.18))
                : (isDimmed ? Math.max(0.03, baseOpacity * 0.16) : baseOpacity),
              isSpotlit: isSpotlit,
              isDimmed: isDimmed,
              tooltip: '"' + queryTok + '" → "' + tokens[j] + '" (' + head.name + ' ' + head.title + '): ' + formatPercent(w),
            });
          }
        }
      }

      // Sort ascending by weight so strongest curves sit crisply on top
      descriptors.sort(function (a, b) {
        return a.weight - b.weight;
      });

      // Render SVG <path> curves
      for (let k = 0; k < descriptors.length; k++) {
        const desc = descriptors[k];
        const cls = 'arcs-path' + (desc.isSpotlit ? ' is-spotlit' : '') + (desc.isDimmed ? ' is-dimmed' : '');

        const pathEl = createSvgEl('path', {
          class: cls,
          d: makeBezierD(desc.x1, y1, desc.x2, y2),
          stroke: desc.strokeColor,
          'stroke-width': desc.strokeWidth.toFixed(4),
          'stroke-opacity': desc.strokeOpacity.toFixed(4),
          'pointer-events': 'stroke',
          'data-weight': desc.weight.toFixed(4),
          'data-head': String(desc.headIndex),
          'data-from': String(activeQueryIndex),
          'data-to': String(desc.keyIndex),
        });

        if (desc.isSpotlit) {
          pathEl.style.filter = 'drop-shadow(0 0 5px rgba(' + desc.headRgb + ',0.58))';
        }

        const titleEl = createSvgEl('title');
        titleEl.textContent = desc.tooltip;
        pathEl.appendChild(titleEl);

        if (desc.isSpotlit) {
          spotlitLayerEl.appendChild(pathEl);
        } else {
          curvesLayerEl.appendChild(pathEl);
        }
      }

      // Render crisp origin & target anchor dots
      if (!isAll) {
        const headColor = getHeadColor(heads[activeHead], theme);
        const originDot = createSvgEl('circle', {
          cx: clamp(qx, 4, width - 4).toFixed(1),
          cy: y1.toFixed(1),
          r: '4',
          fill: headColor,
          stroke: theme === 'dark' ? '#0F172A' : '#FFFFFF',
          'stroke-width': '1.5',
          'pointer-events': 'none',
        });
        nodesLayerEl.appendChild(originDot);

        const weights = evaluation.headResults[activeHead].weights[activeQueryIndex];
        for (let j = 0; j < N; j++) {
          if (causalMask && j > activeQueryIndex) continue;
          const w = clamp(weights[j] || 0, 0, 1);
          if (w < 0.025 && !(hasHoveredKey && j === hoveredKeyIndex)) continue;
          const isSpotlit = hasHoveredKey && j === hoveredKeyIndex;
          const isDimmed = hasHoveredKey && j !== hoveredKeyIndex;
          const r = Math.min(5.2, 1.8 + 3.4 * Math.pow(w, 0.7));
          const dot = createSvgEl('circle', {
            cx: clamp(geom.keyX[j], 4, width - 4).toFixed(1),
            cy: y2.toFixed(1),
            r: (isSpotlit ? r + 1.0 : r).toFixed(2),
            fill: headColor,
            'fill-opacity': (isDimmed ? 0.22 : Math.min(1, 0.35 + 0.65 * w)).toFixed(3),
            'pointer-events': 'none',
          });
          nodesLayerEl.appendChild(dot);
        }
      } else {
        const numHeads = evaluation.headResults.length;
        const centerShift = (numHeads - 1) * 0.5;
        for (let h = 0; h < numHeads; h++) {
          const headColor = getHeadColor(heads[h], theme);
          const xOffset = (h - centerShift) * 4.5;
          const originDot = createSvgEl('circle', {
            cx: clamp(qx + xOffset, 4, width - 4).toFixed(1),
            cy: y1.toFixed(1),
            r: '2.6',
            fill: headColor,
            'fill-opacity': previewHeadIndex !== null && previewHeadIndex !== h ? '0.25' : '0.95',
            'pointer-events': 'none',
          });
          nodesLayerEl.appendChild(originDot);
        }
      }
    }

    // ---- Normalize Incoming State Defensively ----
    function normalizeState(state) {
      if (!state || !state.evaluation || !state.evaluation.model) {
        return null;
      }
      const evaluation = state.evaluation;
      const model = evaluation.model;
      const tokens = Array.isArray(model.tokens) ? model.tokens : [];
      const N = tokens.length;
      if (N === 0) return null;

      const heads = getHeadsMeta(evaluation);
      const numHeads = evaluation.headResults.length;

      let activeHead = state.activeHead;
      if (activeHead !== 'all') {
        const parsed = Number(activeHead);
        activeHead = Number.isInteger(parsed) ? clamp(parsed, 0, Math.max(0, numHeads - 1)) : 0;
      }

      const activeQueryIndex = clamp(
        Number.isInteger(Number(state.activeQueryIndex)) ? Number(state.activeQueryIndex) : 0,
        0,
        N - 1
      );

      let pinnedQueryIndex = normalizeIndex(state.pinnedQueryIndex, N);
      if (pinnedQueryIndex === null && state.pinnedQueryIndex === undefined) {
        pinnedQueryIndex = activeQueryIndex;
      }

      const hoveredKeyIndex = normalizeIndex(state.hoveredKeyIndex, N);
      const pinnedKeyIndex = normalizeIndex(state.pinnedKeyIndex, N);
      const causalMask = state.causalMask !== undefined ? Boolean(state.causalMask) : Boolean(evaluation.causalMask);
      const theme = resolveTheme(state);

      return {
        evaluation: evaluation,
        model: model,
        heads: heads,
        tokens: tokens,
        tokenInfos: model.tokenInfos || null,
        activeHead: activeHead,
        activeQueryIndex: activeQueryIndex,
        pinnedQueryIndex: pinnedQueryIndex,
        hoveredKeyIndex: hoveredKeyIndex,
        pinnedKeyIndex: pinnedKeyIndex,
        causalMask: causalMask,
        theme: theme,
      };
    }

    // ---- Public Update Method ----
    function update(state) {
      if (destroyed) return;
      const norm = normalizeState(state);
      if (!norm) return;

      if (currentState && currentState.activeHead !== norm.activeHead) {
        previewHeadIndex = null;
      }
      currentState = norm;

      const sentenceKey = norm.tokens.join('\u0001');
      const tokensChanged = sentenceKey !== currentSentenceKey;
      if (tokensChanged) {
        currentSentenceKey = sentenceKey;
        lastSvgHoveredKey = null;
        rebuildTokenRows(norm.tokens, norm.tokenInfos);
      }

      updateHeader(norm);
      updateTokenCards(norm);
      updateBreakdown(norm);

      // Center active Query card horizontally inside the scroll viewport on narrow screens when sentence changes
      if (tokensChanged && scrollViewportEl.scrollWidth > scrollViewportEl.clientWidth + 4) {
        const activeCard = queryItems[norm.activeQueryIndex] && queryItems[norm.activeQueryIndex].card;
        if (activeCard) {
          const targetLeft = activeCard.offsetLeft - (scrollViewportEl.clientWidth - activeCard.offsetWidth) * 0.5;
          scrollViewportEl.scrollLeft = Math.max(0, targetLeft);
        }
      }

      // Draw synchronously for immediate visual & test feedback, then refine on next rAF after reflow
      drawSvgArcs(norm);
      scheduleGeometryRedraw();
    }

    function destroy() {
      destroyed = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', handleWindowResize);
      }
      svgEl.removeEventListener('mouseover', handleSvgMouseOver);
      svgEl.removeEventListener('mouseleave', handleSvgMouseLeave);
      svgEl.removeEventListener('click', handleSvgClick);
    }

    return {
      update: update,
      destroy: destroy,
      relayout: scheduleGeometryRedraw,
    };
  }

  // =========================================================================
  // Public Module Export
  // =========================================================================

  AttnLab.ArcsView = {
    mount: function (container, callbacks) {
      if (!container) return;
      if (activeInstance) {
        activeInstance.destroy();
        activeInstance = null;
      }
      activeInstance = createArcsInstance(container, callbacks);
    },
    update: function (state) {
      if (!activeInstance) return;
      activeInstance.update(state);
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
