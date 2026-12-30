/* MiniScript Lab · Web IDE, bytecode debugger & Canvas viewport controller */
(function () {
  'use strict';

  const C = window.MiniScriptCore;
  if (!C || typeof document === 'undefined') return;

  const CODE_LINE_HEIGHT = 23;
  const CODE_PAD_TOP = 14;
  const PANEL_ORDER = ['canvas', 'variables', 'bytecode', 'ast', 'console'];
  const KEYWORDS = C.KEYWORDS;
  const BUILTIN_SET = new Set(C.BUILTIN_NAMES);
  const TABS = [
    { id: 'canvas', label: 'Canvas', icon: 'canvas' },
    { id: 'variables', label: '调用栈与变量', icon: 'stack' },
    { id: 'bytecode', label: '字节码', icon: 'code' },
    { id: 'ast', label: 'AST', icon: 'tree' },
    { id: 'console', label: '控制台', icon: 'console' }
  ];

  const ICONS = {
    canvas: '<svg viewBox="0 0 20 20" fill="none"><rect x="2.8" y="3.6" width="14.4" height="12.8" rx="2.4" stroke="currentColor" stroke-width="1.5"/><path d="M4.6 13.4 8.2 9.6l2.7 2.6 2.1-2 2.4 2.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="7.1" cy="6.9" r="1.05" fill="currentColor"/></svg>',
    stack: '<svg viewBox="0 0 20 20" fill="none"><path d="m10 3.2 6.6 3.3L10 9.8 3.4 6.5 10 3.2Z" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/><path d="m3.8 9.8 6.2 3.1 6.2-3.1M3.8 13.1l6.2 3 6.2-3" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    code: '<svg viewBox="0 0 20 20" fill="none"><path d="m6.4 6-3.6 4 3.6 4M13.6 6l3.6 4-3.6 4M11.3 4.5 8.7 15.5" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    tree: '<svg viewBox="0 0 20 20" fill="none"><circle cx="6" cy="5" r="2" stroke="currentColor" stroke-width="1.45"/><circle cx="14" cy="8" r="2" stroke="currentColor" stroke-width="1.45"/><circle cx="14" cy="15" r="2" stroke="currentColor" stroke-width="1.45"/><path d="M6 7v7.2c0 1 .8 1.8 1.8 1.8H12M7.8 6.2c1 .7 1.7 1.6 4.2 1.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    console: '<svg viewBox="0 0 20 20" fill="none"><rect x="2.8" y="3.6" width="14.4" height="12.8" rx="2.4" stroke="currentColor" stroke-width="1.5"/><path d="m6 8.1 2.2 1.9L6 11.9M10.2 12h3.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    check: '<svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.5"/><path d="m6.6 10.2 2.2 2.2 4.6-4.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    alert: '<svg viewBox="0 0 20 20" fill="none"><path d="M10 3.2 17 16H3L10 3.2Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 7.7v3.8M10 13.9v.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    book: '<svg viewBox="0 0 20 20" fill="none"><path d="M4 5.2c2.3-.8 4.3-.4 6 .9v9c-1.7-1.3-3.7-1.7-6-.9v-9Zm12 0c-2.3-.8-4.3-.4-6 .9v9c1.7-1.3 3.7-1.7 6-.9v-9Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
    terminal: '<svg viewBox="0 0 20 20" fill="none"><path d="m4.2 6.2 3 2.8-3 2.8M9.3 12.3h5.3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  /* ======================================================================
   * Utilities
   * ==================================================================== */
  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function fmtInt(n) {
    return Number(n || 0).toLocaleString('en-US');
  }
  function fmtMs(ms) {
    const v = Math.max(0, ms || 0);
    if (v < 1000) return (v < 100 ? v.toFixed(1) : v.toFixed(0)) + ' ms';
    return (v / 1000).toFixed(2) + ' s';
  }
  function $(id) { return document.getElementById(id); }
  function stepsPerFrame(speed) {
    const s = Math.max(1, Math.min(10, Number(speed) || 1));
    return Math.max(1, Math.round(10 * Math.pow(1.85, s - 1)));
  }
  function emptyState(icon, title, desc, extraClass) {
    return '<div class="empty-state ' + (extraClass || '') + '">' +
      '<div class="empty-icon">' + (ICONS[icon] || ICONS.canvas) + '</div>' +
      '<h3>' + esc(title) + '</h3><p>' + esc(desc) + '</p></div>';
  }
  function valueClass(value) {
    if (value === null || value === undefined) return 'val-null';
    if (typeof value === 'number') return 'val-number';
    if (typeof value === 'boolean') return 'val-boolean';
    if (typeof value === 'string') return 'val-string';
    if (Array.isArray(value)) return 'val-array';
    if (typeof value === 'object' && value.__msType === 'function') return 'val-function';
    if (typeof value === 'object' && (value.__msType === 'builtin' || value.__msType === 'bound')) return 'val-builtin';
    return 'val-object';
  }

  /* ======================================================================
   * Syntax highlighter (tolerant, keeps exact source characters)
   * ==================================================================== */
  function tokSpan(cls, text) {
    return '<span class="' + cls + '">' + esc(text) + '</span>';
  }

  function highlightLine(text, state, isDiag) {
    let out = '';
    let i = 0;
    const n = text.length;
    while (i < n) {
      if (state.inBlock) {
        const end = text.indexOf('*/', i);
        if (end === -1) {
          out += tokSpan('tok-com', text.slice(i));
          i = n;
        } else {
          out += tokSpan('tok-com', text.slice(i, end + 2));
          i = end + 2;
          state.inBlock = false;
        }
        continue;
      }
      const ch = text[i];
      if (ch === '/' && text[i + 1] === '/') {
        out += tokSpan('tok-com', text.slice(i));
        i = n;
        continue;
      }
      if (ch === '#') {
        out += tokSpan('tok-com', text.slice(i));
        i = n;
        continue;
      }
      if (ch === '/' && text[i + 1] === '*') {
        state.inBlock = true;
        out += tokSpan('tok-com', '/*');
        i += 2;
        continue;
      }
      if (ch === '"' || ch === "'") {
        let j = i + 1;
        while (j < n) {
          if (text[j] === '\\') { j += 2; continue; }
          if (text[j] === ch) { j += 1; break; }
          j += 1;
        }
        j = Math.min(j, n);
        out += tokSpan('tok-str', text.slice(i, j));
        i = j;
        continue;
      }
      if (/[0-9]/.test(ch)) {
        let j = i + 1;
        while (j < n && /[0-9]/.test(text[j])) j += 1;
        if (text[j] === '.' && /[0-9]/.test(text[j + 1] || '')) {
          j += 1;
          while (j < n && /[0-9]/.test(text[j])) j += 1;
        }
        if (text[j] === 'e' || text[j] === 'E') {
          let k = j + 1;
          if (text[k] === '+' || text[k] === '-') k += 1;
          if (/[0-9]/.test(text[k] || '')) {
            j = k;
            while (j < n && /[0-9]/.test(text[j])) j += 1;
          }
        }
        out += tokSpan('tok-num', text.slice(i, j));
        i = j;
        continue;
      }
      if (/[A-Za-z_$]/.test(ch)) {
        let j = i + 1;
        while (j < n && /[A-Za-z0-9_$]/.test(text[j])) j += 1;
        const word = text.slice(i, j);
        let k = j;
        while (k < n && (text[k] === ' ' || text[k] === '\t')) k += 1;
        let cls = 'tok-id';
        if (KEYWORDS.has(word)) {
          cls = (word === 'true' || word === 'false' || word === 'null') ? 'tok-bool' : 'tok-kw';
        } else if (BUILTIN_SET.has(word)) {
          cls = 'tok-bi';
        } else if (text[k] === '(') {
          cls = 'tok-fn';
        }
        out += tokSpan(cls, word);
        i = j;
        continue;
      }
      const pair = text.slice(i, i + 2);
      if (pair === '==' || pair === '!=' || pair === '<=' || pair === '>=' || pair === '&&' || pair === '||') {
        out += tokSpan('tok-op', pair);
        i += 2;
        continue;
      }
      if ('+-*/%<>=!'.indexOf(ch) !== -1) {
        out += tokSpan('tok-op', ch);
        i += 1;
        continue;
      }
      if ('(){}[],;:.'.indexOf(ch) !== -1) {
        out += tokSpan('tok-punct', ch);
        i += 1;
        continue;
      }
      if (ch === ' ' || ch === '\t') {
        let j = i + 1;
        while (j < n && (text[j] === ' ' || text[j] === '\t')) j += 1;
        out += esc(text.slice(i, j));
        i = j;
        continue;
      }
      out += tokSpan('tok-invalid', ch);
      i += 1;
    }
    return '<span class="hl-line' + (isDiag ? ' diag-line' : '') + '">' + out + '</span>';
  }

  function highlightCode(source, diagLines) {
    const lines = String(source).split('\n');
    const state = { inBlock: false };
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const lineNo = i + 1;
      out.push(highlightLine(lines[i], state, diagLines && diagLines.has(lineNo)));
    }
    return out.join('\n');
  }

  /* ======================================================================
   * Canvas renderer with incremental scene sync + turtle overlay
   * ==================================================================== */
  const CanvasRenderer = {
    wrap: null,
    frame: null,
    stage: null,
    turtle: null,
    stageCtx: null,
    turtleCtx: null,
    scene: null,
    drawnGen: -1,
    drawnCount: 0,
    cssW: 0,
    cssH: 0,
    frameW: 0,
    frameH: 0,
    dpr: 1,
    turtleVisible: false,
    colorCache: new Map(),
    observer: null,

    init(wrap, frame, stage, turtle) {
      this.wrap = wrap;
      this.frame = frame;
      this.stage = stage;
      this.turtle = turtle;
      this.stageCtx = stage.getContext('2d');
      this.turtleCtx = turtle.getContext('2d');
      if (typeof ResizeObserver !== 'undefined') {
        this.observer = new ResizeObserver(() => this.layout(false));
        this.observer.observe(wrap);
      }
      window.addEventListener('resize', () => this.layout(true));
      this.layout(false);
    },

    resolveColor(color) {
      if (typeof color !== 'string' || !color.trim()) return '#dff6ff';
      if (this.colorCache.has(color)) return this.colorCache.get(color);
      let ok = true;
      if (window.CSS && typeof window.CSS.supports === 'function') {
        ok = window.CSS.supports('color', color);
      }
      const resolved = ok ? color : '#dff6ff';
      this.colorCache.set(color, resolved);
      return resolved;
    },

    layout(forceReplay) {
      if (!this.wrap || !this.wrap.isConnected) return;
      const availW = Math.max(0, this.wrap.clientWidth - 26);
      const availH = Math.max(0, this.wrap.clientHeight - 26);
      if (availW < 60 || availH < 45) return;
      const W = Math.max(140, Math.floor(Math.min(availW, availH * 4 / 3, 960)));
      const H = Math.round(W * 3 / 4);
      if (W === this.frameW && H === this.frameH && !forceReplay) return;
      this.frame.style.width = W + 'px';
      this.frame.style.height = H + 'px';
      this.frameW = W;
      this.frameH = H;
      this.cssW = Math.max(1, this.frame.clientWidth);
      this.cssH = Math.max(1, this.frame.clientHeight);
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      [this.stage, this.turtle].forEach((canvas) => {
        canvas.width = Math.max(1, Math.round(this.cssW * this.dpr));
        canvas.height = Math.max(1, Math.round(this.cssH * this.dpr));
      });
      if (this.scene) this.redrawAll();
      else this.clearAll();
    },

    bindScene(scene) {
      this.scene = scene || null;
      this.drawnGen = -1;
      this.drawnCount = 0;
      this.layout(true);
      if (this.scene) this.sync();
      else this.clearAll();
    },

    clearScene() {
      this.scene = null;
      this.drawnGen = -1;
      this.drawnCount = 0;
      this.clearAll();
    },

    applyTransform(ctx) {
      if (!this.cssW || !this.cssH) return 1;
      const scale = Math.min(this.cssW / 800, this.cssH / 600);
      const ox = (this.cssW - 800 * scale) / 2;
      const oy = (this.cssH - 600 * scale) / 2;
      ctx.setTransform(scale * this.dpr, 0, 0, scale * this.dpr, ox * this.dpr, oy * this.dpr);
      return scale;
    },

    clearAll() {
      if (!this.stageCtx) return;
      this.stageCtx.setTransform(1, 0, 0, 1, 0, 0);
      this.stageCtx.clearRect(0, 0, this.stage.width, this.stage.height);
      this.turtleCtx.setTransform(1, 0, 0, 1, 0, 0);
      this.turtleCtx.clearRect(0, 0, this.turtle.width, this.turtle.height);
    },

    redrawAll() {
      if (!this.stageCtx) return;
      this.clearAll();
      if (!this.scene) return;
      this.applyTransform(this.stageCtx);
      this.drawnGen = this.scene.generation;
      this.drawnCount = this.scene.ops.length;
      this.drawOps(this.scene.ops, 0, this.scene.ops.length);
      this.drawTurtle();
    },

    sync() {
      if (!this.stageCtx) return;
      if (!this.scene) {
        this.clearAll();
        return;
      }
      if (this.drawnGen !== this.scene.generation || this.drawnCount > this.scene.ops.length) {
        this.clearAll();
        this.drawnGen = this.scene.generation;
        this.drawnCount = 0;
      }
      if (this.drawnCount < this.scene.ops.length) {
        this.applyTransform(this.stageCtx);
        this.drawOps(this.scene.ops, this.drawnCount, this.scene.ops.length);
        this.drawnCount = this.scene.ops.length;
      }
      this.applyTransform(this.turtleCtx);
      this.turtleCtx.clearRect(0, 0, 800, 600);
      this.drawTurtle();
    },

    drawOps(ops, from, to) {
      const ctx = this.stageCtx;
      for (let i = from; i < to; i++) {
        const op = ops[i];
        const color = this.resolveColor(op.color);
        const width = Math.max(0.35, Math.min(64, Number(op.width) || 1));
        if (op.type === 'line') {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(op.x1, op.y1);
          ctx.lineTo(op.x2, op.y2);
          ctx.stroke();
        } else if (op.type === 'circle') {
          ctx.beginPath();
          ctx.arc(op.x, op.y, Math.max(0, op.r), 0, Math.PI * 2);
          if (op.fill) {
            ctx.fillStyle = color;
            ctx.fill();
          } else {
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.stroke();
          }
        } else if (op.type === 'rect') {
          if (op.fill) {
            ctx.fillStyle = color;
            ctx.fillRect(op.x, op.y, op.w, op.h);
          } else {
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.lineJoin = 'round';
            ctx.strokeRect(op.x, op.y, op.w, op.h);
          }
        } else if (op.type === 'text') {
          ctx.fillStyle = color;
          ctx.font = '600 15px ' + getComputedStyle(document.body).getPropertyValue('--code-font');
          ctx.textBaseline = 'top';
          ctx.textAlign = 'left';
          ctx.fillText(op.text, op.x, op.y);
        }
      }
    },

    drawTurtle() {
      if (!this.turtleCtx) return;
      if (!this.scene || !this.turtleVisible) return;
      const ctx = this.turtleCtx;
      const t = this.scene.turtle;
      const pulse = 1;
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle * Math.PI / 180);
      ctx.shadowColor = 'rgba(83, 216, 251, .9)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#9ceeff';
      ctx.beginPath();
      ctx.moveTo(0, -12 * pulse);
      ctx.lineTo(7.5, 8 * pulse);
      ctx.lineTo(0, 4.2 * pulse);
      ctx.lineTo(-7.5, 8 * pulse);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(6, 22, 34, .85)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }
  };

  /* ======================================================================
   * IDE state & DOM references
   * ==================================================================== */
  const state = {
    exampleIndex: 0,
    code: '',
    breakpoints: new Set(),
    preview: { ast: null, tokens: null, compiled: null, error: null },
    previewVersion: 0,
    astRenderedVersion: -1,
    diagnostic: null,
    runtimeError: null,
    isAnalyzing: false,
    previewTimer: 0,
    vm: null,
    compiled: null,
    mode: 'idle',
    pauseReason: null,
    selectedFrame: 0,
    currentLine: null,
    skipBreakKey: null,
    speed: 8,
    panelTabs: { primary: 'canvas', secondary: 'variables' },
    split: false,
    bytecodeSelect: 'follow',
    bytecodeSelectorSig: '',
    consoleEntries: [],
    consoleSynced: 0,
    consoleRenderedCount: -1,
    varMemory: new Map(),
    elapsedMs: 0,
    runStartedAt: null,
    raf: 0,
    lastHotRender: 0,
    astSignature: '',
    bytecodeSignature: ''
  };

  const ui = {};
  const panelEls = {};
  let staticEls = {};

  function cacheStatic() {
    const ids = ['app', 'runStatus', 'statusText', 'manualBtn', 'btnRun', 'btnPause', 'btnStepOver', 'btnStepInto', 'btnStepOut',
      'btnContinue', 'btnStop', 'metricSteps', 'metricDepth', 'metricTime', 'speedRange', 'speedOut', 'editor', 'highlight',
      'gutterInner', 'currentLine', 'errorLayer', 'editorStats', 'cursorPos', 'sourceStats', 'diagnosticSummary',
      'breakpointSummary', 'clearBreakpoints', 'primaryTabs', 'splitToggle', 'primaryPane', 'secondaryPane', 'secondaryTabs',
      'secondaryContent', 'manualOverlay', 'manualClose', 'viewBody'];
    for (const id of ids) staticEls[id] = $(id);
  }

  function buildPanels() {
    const canvas = document.createElement('div');
    canvas.className = 'view-panel';
    canvas.dataset.panel = 'canvas';
    canvas.innerHTML = [
      '<div class="panel-toolbar">',
      '  <div class="panel-title"><span class="title-dot"></span>Canvas 实时绘图舞台<span class="subtitle">Turtle · 800×600</span></div>',
      '  <div class="panel-actions"><span class="meta-chip" id="canvasOpsChip">0 ops</span><button type="button" class="mini-btn" id="btnRepaint" title="按当前场景操作列表重新绘制">重绘</button></div>',
      '</div>',
      '<div class="canvas-wrap" id="canvasWrap">',
      '  <div class="stage-frame" id="stageFrame">',
      '    <div class="stage-grid" aria-hidden="true"></div>',
      '    <canvas id="stageCanvas" aria-label="Turtle 绘图画布"></canvas>',
      '    <canvas id="turtleCanvas" aria-hidden="true"></canvas>',
      '    <div class="stage-empty" id="stageEmpty">',
      '      <div class="empty-orb"></div><h3 id="stageEmptyTitle">Turtle 绘图舞台已就绪</h3>',
      '      <p id="stageEmptyDesc">点击“运行”立即执行示范程序；所有图形均由字节码 VM 调用 Turtle API 实时绘制。</p>',
      '    </div>',
      '    <div class="stage-badge"><span class="live-dot"></span>LIVE CANVAS</div>',
      '    <div class="stage-chip top-right">800 × 600</div>',
      '    <div class="stage-chip bottom-left" id="turtleInfo">turtle (400, 300) · 0°</div>',
      '    <div class="stage-chip bottom-right" id="stagePerf">0 步 · 0 ms</div>',
      '  </div>',
      '</div>',
      '<div class="canvas-footer">',
      '  <span class="footer-label">API</span>',
      '  <span class="api-chip">clear</span><span class="api-chip">color</span><span class="api-chip">width</span>',
      '  <span class="api-chip">move</span><span class="api-chip">turn</span><span class="api-chip">forward</span>',
      '  <span class="api-chip">line</span><span class="api-chip">circle</span><span class="api-chip">rect</span><span class="api-chip">text</span>',
      '  <span class="api-chip more">+back</span>',
      '</div>'
    ].join('');
    panelEls.canvas = canvas;

    const variables = document.createElement('div');
    variables.className = 'view-panel';
    variables.dataset.panel = 'variables';
    variables.innerHTML = [
      '<div class="panel-toolbar">',
      '  <div class="panel-title"><span class="title-dot violet"></span>调用栈与变量监控<span class="subtitle">同一 VM 状态 · 实时刷新</span></div>',
      '  <div class="panel-actions"><span class="meta-chip" id="varDepthChip">栈深 0</span></div>',
      '</div>',
      '<div class="panel-scroll" id="variablesBody"></div>'
    ].join('');
    panelEls.variables = variables;

    const bytecode = document.createElement('div');
    bytecode.className = 'view-panel';
    bytecode.dataset.panel = 'bytecode';
    bytecode.innerHTML = [
      '<div class="panel-toolbar">',
      '  <div class="panel-title"><span class="title-dot mint"></span>反汇编字节码<span class="subtitle">线性指令 · 行号映射</span></div>',
      '  <div class="panel-actions"><select class="mini-select" id="bytecodeSelect" aria-label="选择要查看的代码对象"></select></div>',
      '</div>',
      '<div class="bytecode-layout">',
      '  <div class="bytecode-list" id="bytecodeList"></div>',
      '  <aside class="bytecode-side">',
      '    <section class="side-card"><h4>操作数栈 <span id="stackDepthLabel">深度 0</span></h4><div id="stackPreview"></div></section>',
      '    <section class="side-card"><h4>当前指令</h4><div id="currentInstr"></div></section>',
      '    <section class="side-card"><h4>代码对象</h4><div id="codeMeta"></div></section>',
      '  </aside>',
      '</div>'
    ].join('');
    panelEls.bytecode = bytecode;

    const ast = document.createElement('div');
    ast.className = 'view-panel';
    ast.dataset.panel = 'ast';
    ast.innerHTML = [
      '<div class="panel-toolbar">',
      '  <div class="panel-title"><span class="title-dot amber"></span>可视化 AST 语法树<span class="subtitle">递归下降解析结果</span></div>',
      '  <div class="panel-actions"><button type="button" class="mini-btn" id="astExpand">全部展开</button><button type="button" class="mini-btn" id="astCollapse">全部折叠</button></div>',
      '</div>',
      '<div class="ast-stats" id="astStats"></div>',
      '<div class="ast-tree" id="astTree"></div>'
    ].join('');
    panelEls.ast = ast;

    const consolePanel = document.createElement('div');
    consolePanel.className = 'view-panel';
    consolePanel.dataset.panel = 'console';
    consolePanel.innerHTML = [
      '<div class="panel-toolbar">',
      '  <div class="panel-title"><span class="title-dot mint"></span>终端 Console<span class="subtitle">print(...) 标准输出</span></div>',
      '  <div class="panel-actions"><span class="meta-chip" id="consoleCountChip">0 行</span><button type="button" class="mini-btn" id="btnClearConsole">清空</button></div>',
      '</div>',
      '<div class="console-body" id="consoleBody"></div>'
    ].join('');
    panelEls.console = consolePanel;

    ui.editor = staticEls.editor;
    ui.highlight = staticEls.highlight;
    ui.gutterInner = staticEls.gutterInner;
    ui.currentLine = staticEls.currentLine;
    ui.errorLayer = staticEls.errorLayer;

    ui.canvasWrap = canvas.querySelector('#canvasWrap');
    ui.stageFrame = canvas.querySelector('#stageFrame');
    ui.stageCanvas = canvas.querySelector('#stageCanvas');
    ui.turtleCanvas = canvas.querySelector('#turtleCanvas');
    ui.stageEmpty = canvas.querySelector('#stageEmpty');
    ui.stageEmptyTitle = canvas.querySelector('#stageEmptyTitle');
    ui.stageEmptyDesc = canvas.querySelector('#stageEmptyDesc');
    ui.canvasOpsChip = canvas.querySelector('#canvasOpsChip');
    ui.turtleInfo = canvas.querySelector('#turtleInfo');
    ui.stagePerf = canvas.querySelector('#stagePerf');
    ui.btnRepaint = canvas.querySelector('#btnRepaint');

    ui.variablesBody = variables.querySelector('#variablesBody');
    ui.varDepthChip = variables.querySelector('#varDepthChip');

    ui.bytecodeSelect = bytecode.querySelector('#bytecodeSelect');
    ui.bytecodeList = bytecode.querySelector('#bytecodeList');
    ui.stackDepthLabel = bytecode.querySelector('#stackDepthLabel');
    ui.stackPreview = bytecode.querySelector('#stackPreview');
    ui.currentInstr = bytecode.querySelector('#currentInstr');
    ui.codeMeta = bytecode.querySelector('#codeMeta');

    ui.astStats = ast.querySelector('#astStats');
    ui.astTree = ast.querySelector('#astTree');
    ui.astExpand = ast.querySelector('#astExpand');
    ui.astCollapse = ast.querySelector('#astCollapse');

    ui.consoleBody = consolePanel.querySelector('#consoleBody');
    ui.consoleCountChip = consolePanel.querySelector('#consoleCountChip');
    ui.btnClearConsole = consolePanel.querySelector('#btnClearConsole');
  }

  /* ======================================================================
   * Tabs and panel mounting / split view
   * ==================================================================== */
  function tabCount(tabId) {
    if (tabId === 'canvas') return state.vm ? state.vm.scene.ops.length : 0;
    if (tabId === 'variables') return state.vm ? state.vm.frames.length : 0;
    if (tabId === 'bytecode') {
      const info = getBytecodeDisplayInfo();
      return info && info.code ? info.code.instructions.length : 0;
    }
    if (tabId === 'ast') return state.preview.ast ? C.countAstNodes(state.preview.ast) : 0;
    if (tabId === 'console') return state.consoleEntries.length;
    return 0;
  }

  function renderTabBar(container, active, secondary) {
    container.innerHTML = TABS.map((t) => {
      const count = tabCount(t.id);
      const selected = t.id === active;
      return '<button type="button" class="view-tab' + (selected ? ' active' : '') + '" role="tab" data-tab="' + t.id + '" aria-selected="' + (selected ? 'true' : 'false') + '" title="' + esc(t.label) + '">' +
        (ICONS[t.icon] || '') + '<span>' + esc(t.label) + '</span><span class="tab-badge">' + fmtInt(count) + '</span></button>';
    }).join('');
    container.dataset.pane = secondary ? 'secondary' : 'primary';
  }

  function mountPanels() {
    const p = panelEls[state.panelTabs.primary];
    staticEls.primaryPane.replaceChildren(p);
    p.hidden = false;
    if (state.split) {
      const s = panelEls[state.panelTabs.secondary];
      staticEls.secondaryPane.hidden = false;
      staticEls.secondaryContent.replaceChildren(s);
      s.hidden = false;
    } else {
      staticEls.secondaryPane.hidden = true;
      staticEls.secondaryContent.replaceChildren();
    }
    staticEls.viewBody.classList.toggle('split-on', state.split);
    staticEls.splitToggle.setAttribute('aria-pressed', state.split ? 'true' : 'false');
    staticEls.splitToggle.querySelector('span').textContent = state.split ? '退出分屏' : '分屏';
    refreshTabBars();
    requestAnimationFrame(() => {
      if (isPanelVisible('canvas')) CanvasRenderer.layout(true);
      renderVisiblePanels({ forceAst: false });
    });
    renderVisiblePanels({ forceAst: false });
  }

  function isPanelVisible(id) {
    return state.panelTabs.primary === id || (state.split && state.panelTabs.secondary === id);
  }

  function refreshTabBars() {
    renderTabBar(staticEls.primaryTabs, state.panelTabs.primary, false);
    if (state.split) renderTabBar(staticEls.secondaryTabs, state.panelTabs.secondary, true);
    else staticEls.secondaryTabs.innerHTML = '';
  }

  function switchTab(pane, tab) {
    if (!TABS.some((t) => t.id === tab)) return;
    if (pane === 'primary') {
      if (state.split && tab === state.panelTabs.secondary) {
        const old = state.panelTabs.primary;
        state.panelTabs.primary = tab;
        state.panelTabs.secondary = old;
      } else {
        state.panelTabs.primary = tab;
      }
    } else {
      if (tab === state.panelTabs.primary) {
        const old = state.panelTabs.secondary;
        state.panelTabs.secondary = tab;
        state.panelTabs.primary = old;
      } else {
        state.panelTabs.secondary = tab;
      }
    }
    mountPanels();
    renderAll({ revealLine: false });
  }

  function toggleSplit() {
    state.split = !state.split;
    if (state.split && state.panelTabs.secondary === state.panelTabs.primary) {
      state.panelTabs.secondary = state.panelTabs.primary === 'canvas' ? 'variables' : 'canvas';
    }
    mountPanels();
    renderAll({ revealLine: false });
  }

  /* ======================================================================
   * Editor rendering, diagnostics & cursor
   * ==================================================================== */
  function diagLinesSet() {
    const lines = new Set();
    if (state.diagnostic && state.diagnostic.line) lines.add(state.diagnostic.line);
    if (state.runtimeError && state.runtimeError.line) lines.add(state.runtimeError.line);
    return lines;
  }

  function renderGutter() {
    const lineCount = state.code.split('\n').length;
    const diag = diagLinesSet();
    const parts = [];
    for (let line = 1; line <= lineCount; line++) {
      const hasBp = state.breakpoints.has(line);
      const classes = ['gutter-line'];
      if (hasBp) classes.push('has-bp');
      if (state.currentLine === line) classes.push('active');
      if (diag.has(line)) classes.push('has-error');
      const title = '第 ' + line + ' 行 · 点击' + (hasBp ? '取消' : '设置') + '断点';
      parts.push('<button type="button" class="' + classes.join(' ') + '" data-line="' + line + '" tabindex="-1" title="' + title + '" aria-label="' + title + '"><span class="bp-dot"></span><span class="ln">' + line + '</span></button>');
    }
    ui.gutterInner.innerHTML = parts.join('');
    ui.gutterInner.dataset.count = String(lineCount);
  }

  function renderErrorLayer() {
    const diag = diagLinesSet();
    ui.errorLayer.innerHTML = Array.from(diag).map((line) => '<div class="error-band" data-line="' + line + '"></div>').join('');
  }

  function renderEditorMarks() {
    const diag = diagLinesSet();
    ui.highlight.innerHTML = highlightCode(state.code, diag);
    renderGutter();
    renderErrorLayer();
    updateOverlayPositions();
  }

  function updateOverlayPositions() {
    const ed = ui.editor;
    const scrollTop = ed.scrollTop;
    const scrollLeft = ed.scrollLeft;
    ui.highlight.style.transform = 'translate(' + (-scrollLeft) + 'px, ' + (-scrollTop) + 'px)';
    ui.gutterInner.style.transform = 'translateY(' + (-scrollTop) + 'px)';
    if (state.currentLine) {
      const top = CODE_PAD_TOP + (state.currentLine - 1) * CODE_LINE_HEIGHT - scrollTop;
      ui.currentLine.style.transform = 'translateY(' + top + 'px)';
      ui.currentLine.classList.add('visible');
      const isErr = !!(state.runtimeError && state.runtimeError.line === state.currentLine);
      ui.currentLine.classList.toggle('is-error', isErr);
    } else {
      ui.currentLine.classList.remove('visible');
      ui.currentLine.classList.remove('is-error');
    }
    const bands = ui.errorLayer.children;
    for (let i = 0; i < bands.length; i++) {
      const line = Number(bands[i].dataset.line);
      const top = CODE_PAD_TOP + (line - 1) * CODE_LINE_HEIGHT - scrollTop;
      bands[i].style.transform = 'translateY(' + top + 'px)';
    }
  }

  function updateCurrentLineDom() {
    const diag = diagLinesSet();
    const buttons = ui.gutterInner.children;
    for (let i = 0; i < buttons.length; i++) {
      const line = i + 1;
      buttons[i].classList.toggle('active', state.currentLine === line);
      buttons[i].classList.toggle('has-error', diag.has(line));
    }
    updateOverlayPositions();
  }

  function revealSourceLine(line) {
    if (!line) return;
    const ed = ui.editor;
    const top = CODE_PAD_TOP + (line - 1) * CODE_LINE_HEIGHT;
    const viewTop = ed.scrollTop;
    const viewBottom = viewTop + ed.clientHeight;
    if (top < viewTop + CODE_LINE_HEIGHT || top + CODE_LINE_HEIGHT > viewBottom - 10) {
      ed.scrollTop = Math.max(0, top - Math.max(62, ed.clientHeight * 0.34));
    }
    ed.scrollLeft = 0;
    updateOverlayPositions();
  }

  function updateCursor() {
    const pos = ui.editor.selectionStart || 0;
    const before = state.code.slice(0, pos);
    const line = before.split('\n').length;
    const lastNl = before.lastIndexOf('\n');
    const col = pos - lastNl;
    staticEls.cursorPos.textContent = 'Ln ' + line + ', Col ' + col;
  }

  function updateEditorSource() {
    ui.editor.value = state.code;
    ui.editor.scrollTop = 0;
    ui.editor.scrollLeft = 0;
    ui.editor.selectionStart = 0;
    ui.editor.selectionEnd = 0;
    const lineCount = state.code.split('\n').length;
    staticEls.editorStats.textContent = lineCount + ' 行';
    staticEls.sourceStats.textContent = fmtInt(state.code.length) + ' 字符';
    renderEditorMarks();
    updateCursor();
  }

  function refreshEditorAfterInput() {
    const lineCount = state.code.split('\n').length;
    for (const bp of Array.from(state.breakpoints)) {
      if (bp > lineCount) state.breakpoints.delete(bp);
    }
    staticEls.editorStats.textContent = lineCount + ' 行';
    staticEls.sourceStats.textContent = fmtInt(state.code.length) + ' 字符';
    renderEditorMarks();
    updateCursor();
  }

  function updateDiagnosticSummary() {
    const el = staticEls.diagnosticSummary;
    const diag = state.runtimeError || state.diagnostic;
    el.classList.remove('diag-ok', 'diag-err');
    if (state.isAnalyzing) {
      el.classList.add('diag-ok');
      el.textContent = '正在分析…';
      el.title = '正在重新解析并编译当前源码';
      return;
    }
    if (diag) {
      el.classList.add('diag-err');
      const kind = state.runtimeError ? '运行时错误' : (diag.phase || '语法') + '错误';
      el.textContent = kind + ' · L' + diag.line + ':' + diag.col;
      el.title = '第 ' + diag.line + ' 行，第 ' + diag.col + ' 列：' + diag.message;
    } else if (state.preview.compiled) {
      el.classList.add('diag-ok');
      el.textContent = '编译通过 · ' + state.preview.compiled.code.instructions.length + ' 指令';
      el.title = '词法、语法与字节码编译均已通过';
    } else {
      el.classList.add('diag-ok');
      el.textContent = '等待编译';
      el.title = '';
    }
  }

  function updateBreakpointUI() {
    staticEls.breakpointSummary.textContent = '断点 ' + state.breakpoints.size;
    staticEls.clearBreakpoints.disabled = state.breakpoints.size === 0;
  }

  function toggleBreakpoint(line) {
    if (!line || line < 1) return;
    if (state.breakpoints.has(line)) state.breakpoints.delete(line);
    else state.breakpoints.add(line);
    renderGutter();
    renderErrorLayer();
    updateBreakpointUI();
    updateOverlayPositions();
  }

  /* ======================================================================
   * AST renderer
   * ==================================================================== */
  function literalDesc(node) {
    if (node.value === null) return 'null';
    if (typeof node.value === 'string') return JSON.stringify(node.value);
    return String(node.value);
  }

  function astMeta(node) {
    switch (node.type) {
      case 'Program': return { badge: 'Program', desc: '程序根节点', color: 'violet', open: true };
      case 'BlockStmt': return { badge: 'Block', desc: '{ ' + node.body.length + ' 条语句 }', color: 'slate', open: true };
      case 'VarDecl': return { badge: 'VarDecl', desc: 'let ' + node.name, color: 'cyan', open: false };
      case 'FunctionDecl': return { badge: 'FunctionDecl', desc: 'fn ' + node.name, color: 'pink', open: true };
      case 'FunctionExpr': return { badge: 'FunctionExpr', desc: (node.name ? 'fn ' + node.name : '匿名 fn'), color: 'pink', open: true };
      case 'IfStmt': return { badge: 'If', desc: node.alternate ? 'if / else 分支' : 'if 分支', color: 'amber', open: true };
      case 'WhileStmt': return { badge: 'While', desc: 'while 循环', color: 'amber', open: true };
      case 'ForStmt': return { badge: 'For', desc: 'for 计数循环', color: 'amber', open: true };
      case 'ReturnStmt': return { badge: 'Return', desc: 'return', color: 'green', open: false };
      case 'BreakStmt': return { badge: 'Break', desc: 'break', color: 'red', open: false };
      case 'ContinueStmt': return { badge: 'Continue', desc: 'continue', color: 'red', open: false };
      case 'ExprStmt': return { badge: 'ExprStmt', desc: '表达式语句', color: 'slate', open: false };
      case 'BinaryExpr': return { badge: 'Binary', desc: 'operator ' + node.operator, color: 'blue', open: false };
      case 'UnaryExpr': return { badge: 'Unary', desc: 'operator ' + node.operator, color: 'blue', open: false };
      case 'AssignmentExpr': return { badge: 'Assign', desc: 'operator =', color: 'blue', open: false };
      case 'CallExpr': return { badge: 'Call', desc: '调用 · ' + node.args.length + ' 个参数', color: 'cyan', open: false };
      case 'MemberExpr': return { badge: 'Member', desc: '.' + node.property, color: 'blue', open: false };
      case 'IndexExpr': return { badge: 'Index', desc: '对象下标访问', color: 'blue', open: false };
      case 'ArrayExpr': return { badge: 'Array', desc: '[' + node.elements.length + ' 项]', color: 'green', open: false };
      case 'ObjectExpr': return { badge: 'Object', desc: '{' + node.properties.length + ' 个属性}', color: 'green', open: false };
      case 'Identifier': return { badge: 'Ident', desc: node.name, color: 'cyan', leaf: true };
      case 'Literal': return { badge: 'Literal', desc: literalDesc(node), color: 'amber', leaf: true };
      default: return { badge: node.type, desc: '', color: 'slate', open: false };
    }
  }

  function astChildren(node) {
    const out = [];
    function add(label, child) { if (child) out.push({ label, node: child }); }
    switch (node.type) {
      case 'Program':
      case 'BlockStmt':
        node.body.forEach((n, i) => add('#' + (i + 1), n));
        break;
      case 'VarDecl': add('init', node.init); break;
      case 'FunctionDecl':
      case 'FunctionExpr': add('body', node.body); break;
      case 'IfStmt':
        add('test', node.test); add('then', node.consequent); add('else', node.alternate); break;
      case 'WhileStmt':
        add('test', node.test); add('body', node.body); break;
      case 'ForStmt':
        add('init', node.init); add('test', node.test); add('update', node.update); add('body', node.body); break;
      case 'ReturnStmt': add('value', node.argument); break;
      case 'ExprStmt': add('expr', node.expression); break;
      case 'BinaryExpr': add('left', node.left); add('right', node.right); break;
      case 'UnaryExpr': add('argument', node.argument); break;
      case 'AssignmentExpr': add('target', node.target); add('value', node.value); break;
      case 'CallExpr':
        add('callee', node.callee);
        node.args.forEach((a, i) => add('arg ' + i, a));
        break;
      case 'MemberExpr': add('object', node.object); break;
      case 'IndexExpr': add('object', node.object); add('index', node.index); break;
      case 'ArrayExpr': node.elements.forEach((e, i) => add('[' + i + ']', e)); break;
      case 'ObjectExpr':
        node.properties.forEach((p) => add('key ' + JSON.stringify(p.key), p.value));
        break;
      default: break;
    }
    return out;
  }

  function astNodeHtml(node, depth) {
    if (!node) return '';
    const meta = astMeta(node);
    const kids = astChildren(node);
    const loc = node.line ? '<span class="ast-loc">L' + node.line + ':' + node.col + '</span>' : '';
    const extraParams = (node.type === 'FunctionDecl' || node.type === 'FunctionExpr') && node.params.length
      ? '<span class="ast-params"><span>params</span>' + node.params.map((p) => '<span class="ast-param">' + esc(p) + '</span>').join('') + '</span>'
      : '';
    if (!kids.length) {
      return '<div class="ast-leaf"><span class="ast-badge ast-c-' + meta.color + '">' + esc(meta.badge) + '</span><span class="ast-desc">' + esc(meta.desc) + '</span>' + loc + '</div>';
    }
    const open = depth < 2 || meta.open === true;
    const childHtml = kids.map((k) =>
      '<div class="ast-child">' +
        '<div class="ast-key">' + esc(k.label) + '</div>' +
        astNodeHtml(k.node, depth + 1) +
      '</div>'
    ).join('');
    return '<details class="ast-node"' + (open ? ' open' : '') + '>' +
      '<summary class="ast-summary"><span class="ast-caret">▸</span><span class="ast-badge ast-c-' + meta.color + '">' + esc(meta.badge) + '</span><span class="ast-desc">' + esc(meta.desc) + '</span>' + loc + '</summary>' +
      extraParams +
      '<div class="ast-children">' + childHtml + '</div>' +
      '</details>';
  }

  function renderAstPanel(opts) {
    const force = opts && opts.forceAst;
    if (state.astRenderedVersion === state.previewVersion && ui.astTree.childElementCount > 0 && !force) return;
    state.astRenderedVersion = state.previewVersion;
    const ast = state.preview.ast;
    const err = state.preview.error;
    if (!ast) {
      const kind = err ? '语法解析失败' : '等待源码分析';
      const desc = err ? ('[' + err.phase + '错误] 第 ' + err.line + ' 行，第 ' + err.col + ' 列：' + err.message) : '输入合法 MiniScript 程序后，这里会实时展示抽象语法树。';
      ui.astStats.innerHTML = '<span class="ast-stat err">AST <b>—</b></span><span>修复语法错误后自动重建语法树</span>';
      ui.astTree.innerHTML = emptyState('alert', kind, desc, 'error');
      return;
    }
    const tokenCount = Math.max(0, (state.preview.tokens ? state.preview.tokens.length : 1) - 1);
    const nodes = C.countAstNodes(ast);
    const functions = C.countFunctions(ast);
    const ok = !err;
    ui.astStats.innerHTML = [
      '<span class="ast-stat">Tokens <b>' + fmtInt(tokenCount) + '</b></span>',
      '<span class="ast-stat">Nodes <b>' + fmtInt(nodes) + '</b></span>',
      '<span class="ast-stat">Functions <b>' + fmtInt(functions) + '</b></span>',
      '<span class="ast-stat ' + (ok ? 'ok' : 'err') + '">' + (ok ? '编译通过' : '编译阶段错误') + ' <b>' + (ok ? 'OK' : 'ERR') + '</b></span>'
    ].join('');
    ui.astTree.innerHTML = astNodeHtml(ast, 0);
  }

  /* ======================================================================
   * Variables / Call Stack renderer
   * ==================================================================== */
  function frameDisplayLocation(frame, topPos, vm) {
    if (topPos === 0 && vm.failed && vm.error) return { line: vm.error.line, col: vm.error.col };
    if (topPos === 0) {
      const idx = Math.max(0, Math.min(frame.ip, frame.code.instructions.length - 1));
      const ins = frame.code.instructions[idx];
      if (ins) return { line: ins.line, col: ins.col };
    }
    return { line: frame.lastLine || 1, col: frame.lastCol || 1 };
  }

  function variableTableHtml(list, frame, category, thirdHeader, thirdRenderer) {
    if (!list.length) return '';
    const rows = list.map((b) => {
      const text = C.formatValue(b.value, { inspect: true, maxLength: 128 });
      const key = 'f' + frame.id + ':' + category + ':' + b.name;
      const prev = state.varMemory.get(key);
      state.varMemory.set(key, text);
      const changed = prev !== undefined && prev !== text;
      const type = C.typeName(b.value);
      const scopeSub = category === 'locals' && b.envKind === 'block' ? '<span class="var-scope">block 作用域</span>' : '';
      const third = thirdRenderer ? thirdRenderer(b) : '<span class="type-badge">' + esc(type) + '</span>';
      return '<tr class="var-row' + (changed ? ' changed' : '') + '">' +
        '<td><span class="var-name">' + esc(b.name) + '</span>' + scopeSub + '</td>' +
        '<td><span class="var-value ' + valueClass(b.value) + '">' + esc(text) + '</span></td>' +
        '<td>' + third + '</td></tr>';
    }).join('');
    return '<table class="var-table"><thead><tr><th>名称</th><th>值</th><th>' + esc(thirdHeader) + '</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }

  function globalBindingsFromVM(vm) {
    const out = [];
    if (vm && vm.globalEnv && vm.globalEnv.vars) {
      for (const [name, value] of vm.globalEnv.vars.entries()) {
        out.push({ name, value, envKind: 'global', envLabel: 'global' });
      }
    }
    return out;
  }

  function globalVarsCardHtml(globalList, open) {
    const html = variableTableHtml(globalList, { id: 'done' }, 'global', '类型');
    return '<details class="var-card global-wrap"' + (open ? ' open' : '') + '>' +
      '<summary><span>全局变量 · Global</span><span class="card-count">' + globalList.length + '</span></summary>' +
      (html || '<div class="binding-empty">全局环境为空。</div>') +
      '</details>';
  }

  function renderVariablesPanel() {
    const vm = state.vm;
    const depth = vm ? vm.frames.length : 0;
    ui.varDepthChip.textContent = '栈深 ' + depth;
    if (!vm) {
      let title = '等待运行';
      let desc = '点击“运行”或“单步步入”后，这里会实时显示调用栈、当前帧局部变量、闭包捕获与全局变量。';
      let icon = 'stack';
      let extra = '';
      if (state.mode === 'error') {
        title = state.runtimeError ? '运行时错误中止' : '编译失败';
        desc = state.runtimeError ? '错误原因与调用栈回溯已输出到 Console，修复后可重新运行。' : '修复词法、语法或编译错误后，即可继续观察调用栈与变量。';
        icon = 'alert';
        extra = 'error';
      }
      ui.variablesBody.innerHTML = '<div class="var-empty-wrap">' + emptyState(icon, title, desc, extra) + '</div>';
      return;
    }
    if (!vm.frames.length) {
      const globals = globalBindingsFromVM(vm);
      ui.variablesBody.innerHTML = '<div class="var-empty-wrap">' +
        emptyState('check', '程序执行完成', '调用栈已清空；全局变量与仍被引用的闭包环境保留到停止重置前。') +
        '</div>' + globalVarsCardHtml(globals, true);
      return;
    }
    const frames = vm.frames;
    if (state.selectedFrame < 0 || state.selectedFrame >= frames.length) state.selectedFrame = 0;
    const stackRows = [];
    for (let pos = 0; pos < frames.length; pos++) {
      const f = frames[frames.length - 1 - pos];
      const loc = frameDisplayLocation(f, pos, vm);
      const argText = f.argNames.map((name, i) => name + '=' + C.formatValue(f.args[i], { inspect: false, maxLength: 24 })).join(', ');
      const classes = ['frame-row'];
      if (pos === 0) classes.push('top-frame');
      if (pos === state.selectedFrame) classes.push('selected');
      stackRows.push(
        '<button type="button" class="' + classes.join(' ') + '" data-frame-pos="' + pos + '" title="点击检查该帧的局部变量与闭包">' +
        '<span class="frame-no">' + (frames.length - pos) + '</span>' +
        '<span class="frame-main"><span class="frame-name">' + esc(f.name) + '</span>' + (argText ? '<span class="frame-args">' + esc(argText) + '</span>' : '') + '</span>' +
        '<span class="frame-side"><span class="frame-loc">L' + loc.line + ':' + loc.col + '</span><span class="frame-tag">' + (pos === 0 ? '当前帧' : (pos === state.selectedFrame ? '已选中' : '调用者')) + '</span></span>' +
        '</button>'
      );
    }
    const frame = frames[frames.length - 1 - state.selectedFrame];
    const bindings = C.getFrameBindings(frame, vm);
    const localsHtml = variableTableHtml(bindings.locals, frame, 'locals', '类型');
    const closureHtml = variableTableHtml(bindings.closure, frame, 'closure', '捕获自', (b) =>
      '<span class="type-badge">' + esc(b.envKind === 'block' ? 'block' : b.envLabel) + '</span>'
    );
    const globalHtml = variableTableHtml(bindings.global, frame, 'global', '类型');

    ui.variablesBody.innerHTML = [
      '<section class="var-card">',
      '  <div class="card-head"><h3><span class="section-icon">' + ICONS.stack + '</span>调用栈 Call Stack</h3><span class="card-count">' + frames.length + ' 帧</span></div>',
      '  <div class="stack-list">' + stackRows.join('') + '</div>',
      '</section>',
      '<section class="var-card">',
      '  <div class="card-head"><h3><span class="section-icon">' + ICONS.code + '</span>局部变量<span class="card-hint">' + esc(frame.name) + '</span></h3><span class="card-count">' + bindings.locals.length + '</span></div>',
      localsHtml || '<div class="binding-empty">当前帧尚无局部变量。单步执行 <strong>let</strong> 声明后会出现在这里。</div>',
      '</section>',
      '<section class="var-card">',
      '  <div class="card-head"><h3><span class="section-icon">' + ICONS.tree + '</span>闭包捕获<span class="card-hint">外层环境帧</span></h3><span class="card-count">' + bindings.closure.length + '</span></div>',
      closureHtml || '<div class="binding-empty">此帧的闭包直接引用 <strong>全局环境</strong>，未捕获外层局部帧。</div>',
      '</section>',
      '<details class="var-card global-wrap"' + (bindings.global.length <= 18 ? ' open' : '') + '>',
      '  <summary><span>全局变量 · Global</span><span class="card-count">' + bindings.global.length + '</span></summary>',
      globalHtml || '<div class="binding-empty">全局环境为空。</div>',
      '</details>'
    ].join('');
  }

  /* ======================================================================
   * Bytecode / disassembly renderer
   * ==================================================================== */
  function opClass(op) {
    if (op.indexOf('JUMP') === 0) return 'op-jump';
    if (op === 'MAKE_FUNCTION' || op === 'CALL' || op === 'RETURN' || op === 'HALT') return 'op-fn';
    if (op === 'ENTER_SCOPE' || op === 'EXIT_SCOPE') return 'op-scope';
    if (op === 'ADD' || op === 'SUB' || op === 'MUL' || op === 'DIV' || op === 'MOD' || op === 'NEG' || op === 'POS' || op === 'NOT' || op === 'EQ' || op === 'NEQ' || op === 'LT' || op === 'LTE' || op === 'GT' || op === 'GTE') return 'op-arith';
    return '';
  }

  function getTopFrame(vm) {
    return vm && vm.frames.length ? vm.frames[vm.frames.length - 1] : null;
  }

  function getActiveCodes() {
    if (state.vm) return state.vm.codes;
    if (state.preview.compiled) return state.preview.compiled.codes;
    return null;
  }

  function getBytecodeDisplayInfo() {
    const codes = getActiveCodes();
    if (!codes || !codes.length) return null;
    const vm = state.vm;
    const top = getTopFrame(vm);
    let code = codes[0];
    let curIp = -1;
    let followsTop = false;
    if (state.bytecodeSelect === 'follow') {
      if (top) {
        code = top.code;
        followsTop = true;
        curIp = (vm.failed && state.runtimeError) ? Math.max(0, top.ip - 1) : top.ip;
      } else if (vm && vm.lastLocation && state.mode === 'finished') {
        const found = codes.find((c) => c.id === vm.lastLocation.codeId);
        if (found) {
          code = found;
          curIp = vm.lastLocation.ip;
        }
      }
    } else {
      const found = codes.find((c) => String(c.id) === String(state.bytecodeSelect));
      if (found) code = found;
      if (top && top.code === code) {
        followsTop = true;
        curIp = (vm.failed && state.runtimeError) ? Math.max(0, top.ip - 1) : top.ip;
      }
    }
    if (curIp >= code.instructions.length) curIp = code.instructions.length - 1;
    return { code, codes, curIp, followsTop, top, vm };
  }

  function syncBytecodeSelector(codes) {
    const sig = codes.map((c) => c.id + ':' + c.name + ':' + c.instructions.length).join('|');
    if (state.bytecodeSelectorSig !== sig) {
      state.bytecodeSelectorSig = sig;
      const options = ['<option value="follow">跟随当前帧</option>'].concat(codes.map((c) =>
        '<option value="' + c.id + '">' + esc(c.name) + ' · fn#' + c.id + ' · ' + c.instructions.length + ' 条</option>'
      ));
      ui.bytecodeSelect.innerHTML = options.join('');
    }
    let selected = state.bytecodeSelect;
    if (selected !== 'follow' && !codes.some((c) => String(c.id) === String(selected))) {
      selected = 'follow';
      state.bytecodeSelect = 'follow';
    }
    ui.bytecodeSelect.value = String(selected);
  }

  function renderBytecodePanel(opts) {
    const info = getBytecodeDisplayInfo();
    if (!info) {
      state.bytecodeSignature = '';
      state.bytecodeSelectorSig = '';
      ui.bytecodeSelect.innerHTML = '<option value="follow">跟随当前帧</option>';
      ui.bytecodeList.innerHTML = emptyState('code', '尚未生成字节码', '修复源码中的错误后，Compiler 会生成带操作码、操作数与行号映射表的线性字节码。');
      ui.stackDepthLabel.textContent = '深度 0';
      ui.stackPreview.innerHTML = '<div class="side-empty">栈为空</div>';
      ui.currentInstr.innerHTML = '<span class="side-empty">暂无当前指令</span>';
      ui.codeMeta.innerHTML = '<div class="side-empty">暂无代码对象</div>';
      return;
    }
    const code = info.code;
    const codes = info.codes;
    const curIp = info.curIp;
    const reveal = !!(opts && opts.reveal);
    syncBytecodeSelector(codes);
    const rows = [];
    for (let i = 0; i < code.instructions.length; i++) {
      const row = C.formatInstruction(code, i, codes);
      const isCur = i === curIp;
      rows.push(
        '<div class="bc-row' + (isCur ? ' current' : '') + '" data-ip="' + i + '">' +
        '<span class="bc-arrow">' + (isCur ? '▸' : '') + '</span>' +
        '<span class="bc-ip">' + C.padIp(i) + '</span>' +
        '<span class="bc-op ' + opClass(row.op) + '">' + esc(row.op) + '</span>' +
        '<span class="bc-arg' + (row.argText ? '' : ' arg-empty') + '">' + esc(row.argText || '—') + '</span>' +
        '<span class="bc-line">L' + row.line + ':' + row.col + '</span>' +
        '</div>'
      );
    }
    ui.bytecodeList.innerHTML = rows.join('');
    if (reveal && curIp >= 0) {
      const el = ui.bytecodeList.querySelector('.bc-row.current');
      if (el) {
        const top = el.offsetTop;
        const viewTop = ui.bytecodeList.scrollTop;
        const viewBottom = viewTop + ui.bytecodeList.clientHeight;
        if (top < viewTop + 28 || top + 26 > viewBottom - 10) {
          ui.bytecodeList.scrollTop = Math.max(0, top - ui.bytecodeList.clientHeight * 0.42);
        }
      }
    }

    const top = info.top;
    const stack = top ? top.stack : [];
    ui.stackDepthLabel.textContent = '深度 ' + stack.length + (top ? ' · 当前帧' : '');
    if (!stack.length) {
      ui.stackPreview.innerHTML = '<div class="side-empty">操作数栈为空</div>';
    } else {
      const items = [];
      for (let k = stack.length - 1, shown = 0; k >= 0 && shown < 9; k--, shown++) {
        const isTop = k === stack.length - 1;
        items.push(
          '<div class="stack-item' + (isTop ? ' top' : '') + '">' +
          '<span class="stack-idx">S[' + k + ']</span>' +
          '<span class="stack-val">' + esc(C.formatValue(stack[k], { inspect: true, maxLength: 44 })) + '</span></div>'
        );
      }
      if (stack.length > 9) items.push('<div class="side-empty">… 另有 ' + (stack.length - 9) + ' 项操作数</div>');
      ui.stackPreview.innerHTML = items.join('');
    }

    ui.currentInstr.innerHTML = renderCurrentInstructionHtml(code, curIp, info);
    ui.codeMeta.innerHTML = renderCodeMetaHtml(code, codes);
    state.bytecodeSignature = code.id + ':' + curIp + ':' + (top ? top.id + ':' + top.stack.length : '0');
  }

  function renderCurrentInstructionHtml(code, curIp, info) {
    if (curIp < 0) {
      return '<span class="side-empty">尚未到达执行指令。点击“运行”或单步执行后将实时追踪 IP。</span>';
    }
    const row = C.formatInstruction(code, curIp, info.codes);
    const hint = info.followsTop ? '正在执行 / 即将执行' : '静态查看（非当前执行帧）';
    return '<p class="cur-instr"><span class="ci-op">' + C.padIp(curIp) + '  ' + esc(row.op) + '</span>' +
      (row.argText ? '  ' + esc(row.argText) : '') +
      '<span class="ci-loc">L' + row.line + ':' + row.col + ' · ' + hint + '</span></p>';
  }

  function renderCodeMetaHtml(code, codes) {
    const fnNames = code.functions.map((id) => {
      const target = codes[id];
      return target ? target.name : ('fn#' + id);
    });
    const rows = [
      ['名称', code.name],
      ['代码对象', 'fn#' + code.id + (code.id === 0 ? ' · 根脚本' : '')],
      ['参数', code.params.length ? code.params.join(', ') : '—'],
      ['指令数', fmtInt(code.instructions.length)],
      ['常量池', fmtInt(code.constants.length)],
      ['嵌套函数', fnNames.length ? fnNames.join(', ') : '—']
    ];
    return rows.map((r) => '<div class="code-meta-row"><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b></div>').join('');
  }

  /* ======================================================================
   * Console renderer & log helpers
   * ==================================================================== */
  function syncConsole() {
    if (!state.vm) return;
    const out = state.vm.output;
    if (state.consoleSynced > out.length) state.consoleSynced = out.length;
    while (state.consoleSynced < out.length) {
      const entry = out[state.consoleSynced];
      state.consoleSynced += 1;
      state.consoleEntries.push({ kind: entry.kind || 'log', text: String(entry.text == null ? '' : entry.text) });
    }
  }

  function appendConsoleError(message, loc, stackTrace) {
    state.consoleEntries.push({ kind: 'error', text: message, loc: loc || '' });
    if (stackTrace) {
      for (const f of stackTrace) {
        state.consoleEntries.push({ kind: 'trace', text: 'at ' + f.name + '  ·  第 ' + f.line + ' 行，第 ' + f.col + ' 列' });
      }
    }
  }

  function appendCompileErrorToConsole(err) {
    const phase = err.phase || '语法';
    appendConsoleError('[' + phase + '错误] 第 ' + err.line + ' 行，第 ' + err.col + ' 列：' + err.message, 'L' + err.line + ':' + err.col, null);
  }

  function appendRuntimeErrorToConsole(err) {
    appendConsoleError('[运行时错误] 第 ' + err.line + ' 行，第 ' + err.col + ' 列：' + err.message, 'L' + err.line + ':' + err.col, err.stackTrace);
  }

  function renderConsolePanel(opts) {
    syncConsole();
    ui.consoleCountChip.textContent = state.consoleEntries.length + ' 行';
    if (!state.consoleEntries.length) {
      ui.consoleBody.innerHTML = emptyState('terminal', 'Console 等待输出', '运行脚本后，print(...) 的输出、编译诊断与运行时错误会显示在这里。');
      state.consoleRenderedCount = 0;
      return;
    }
    const wasNearBottom = ui.consoleBody.scrollHeight - ui.consoleBody.scrollTop - ui.consoleBody.clientHeight < 96;
    const promptByKind = { log: '›', meta: '✓', info: 'ℹ', error: '✕', trace: '↳' };
    ui.consoleBody.innerHTML = state.consoleEntries.map((entry) => {
      const kind = entry.kind || 'log';
      const prompt = promptByKind[kind] || '›';
      return '<div class="console-row kind-' + esc(kind) + '">' +
        '<span class="console-prompt">' + prompt + '</span>' +
        '<span class="console-text">' + esc(entry.text) + '</span>' +
        '<span class="console-loc">' + esc(entry.loc || '') + '</span>' +
        '</div>';
    }).join('');
    state.consoleRenderedCount = state.consoleEntries.length;
    if ((opts && opts.forceScroll) || wasNearBottom) ui.consoleBody.scrollTop = ui.consoleBody.scrollHeight;
  }

  /* ======================================================================
   * Canvas chips & placeholder
   * ==================================================================== */
  function updateCanvasChips() {
    const vm = state.vm;
    const scene = vm ? vm.scene : null;
    const t = scene ? scene.turtle : null;
    ui.canvasOpsChip.textContent = (scene ? scene.ops.length : 0) + ' ops';
    if (t) {
      const angle = ((t.angle % 360) + 360) % 360;
      ui.turtleInfo.textContent = 'turtle (' + Math.round(t.x) + ', ' + Math.round(t.y) + ') · ' + Math.round(angle) + '°';
    } else {
      ui.turtleInfo.textContent = 'turtle (400, 300) · 0°';
    }
    ui.stagePerf.textContent = fmtInt(vm ? vm.steps : 0) + ' 步 · ' + fmtMs(getElapsed());
  }

  function updateCanvasPlaceholder() {
    const vm = state.vm;
    const scene = vm ? vm.scene : null;
    let show = true;
    let title = 'Turtle 绘图舞台已就绪';
    let desc = '点击“运行”立即执行示范程序；所有图形均由字节码 VM 调用 Turtle API 实时绘制。';
    if (scene && scene.ops.length > 0) {
      show = false;
    } else if (vm) {
      if (state.mode === 'running' || state.mode === 'paused') {
        title = 'Turtle 已就位';
        desc = '等待第一条绘图指令执行…';
      } else if (state.mode === 'error') {
        title = '执行已中止';
        desc = '错误发生在产生绘图输出之前，请查看 Console 中的诊断信息。';
      } else if (state.mode === 'finished') {
        title = '程序执行完成';
        desc = '本程序没有调用绘图 API；可切换到 Console、调用栈或字节码视图查看执行详情。';
      } else {
        show = false;
      }
    }
    ui.stageEmpty.hidden = !show;
    if (show) {
      ui.stageEmptyTitle.textContent = title;
      ui.stageEmptyDesc.textContent = desc;
    }
  }

  function syncScene() {
    const vm = state.vm;
    if (vm) {
      CanvasRenderer.turtleVisible = state.mode === 'running' || state.mode === 'paused' || state.mode === 'error';
      CanvasRenderer.sync();
    } else if (CanvasRenderer.scene) {
      CanvasRenderer.clearScene();
    }
    updateCanvasChips();
    updateCanvasPlaceholder();
  }

  function renderCanvasPanel() {
    CanvasRenderer.layout(false);
    updateCanvasChips();
    updateCanvasPlaceholder();
    if (state.vm) {
      CanvasRenderer.turtleVisible = state.mode === 'running' || state.mode === 'paused' || state.mode === 'error';
      CanvasRenderer.sync();
    }
  }

  /* ======================================================================
   * Source analysis / compilation preview
   * ==================================================================== */
  function analyzeEditor() {
    const source = state.code;
    let ast = null;
    let tokens = null;
    let compiled = null;
    let error = null;
    try {
      const parsed = C.parse(source);
      ast = parsed.ast;
      tokens = parsed.tokens;
    } catch (err) {
      error = err;
    }
    if (!error) {
      try {
        compiled = C.compile(source);
      } catch (err) {
        error = err;
      }
    }
    state.preview = { ast, tokens, compiled, error };
    state.previewVersion += 1;
    state.astRenderedVersion = -1;
    state.diagnostic = error || null;
    state.runtimeError = null;
    state.isAnalyzing = false;
    state.bytecodeSelectorSig = '';
  }

  function requestPreviewAnalysis() {
    clearTimeout(state.previewTimer);
    state.previewTimer = setTimeout(() => {
      analyzeEditor();
      renderAll({ revealLine: false });
    }, 170);
  }

  function invalidateRuntimeForEdit() {
    clearTimeout(state.previewTimer);
    state.raf && cancelAnimationFrame(state.raf);
    state.raf = 0;
    state.vm = null;
    state.compiled = null;
    state.mode = 'idle';
    state.pauseReason = null;
    state.selectedFrame = 0;
    state.currentLine = null;
    state.skipBreakKey = null;
    state.runtimeError = null;
    state.diagnostic = null;
    state.consoleEntries = [];
    state.consoleSynced = 0;
    state.consoleRenderedCount = -1;
    state.varMemory.clear();
    state.elapsedMs = 0;
    state.runStartedAt = null;
    state.isAnalyzing = true;
    state.bytecodeSelectorSig = '';
    CanvasRenderer.clearScene();
  }

  function handleEditorInput() {
    state.code = ui.editor.value;
    invalidateRuntimeForEdit();
    refreshEditorAfterInput();
    updateDiagnosticSummary();
    updateStatusPill();
    updateToolbarButtons();
    updateMetrics();
    updateBreakpointUI();
    refreshTabBars();
    syncScene();
    renderConsolePanel({});
    renderVariablesPanel();
    renderBytecodePanel({ reveal: false });
    requestPreviewAnalysis();
  }

  /* ======================================================================
   * Session lifecycle, scheduler & debugger actions
   * ==================================================================== */
  function getElapsed() {
    return state.elapsedMs + (state.runStartedAt != null ? performance.now() - state.runStartedAt : 0);
  }

  function accountElapsed() {
    if (state.runStartedAt != null) {
      state.elapsedMs += performance.now() - state.runStartedAt;
      state.runStartedAt = null;
    }
  }

  function cancelRunLoop() {
    if (state.raf) cancelAnimationFrame(state.raf);
    state.raf = 0;
  }

  function compileCurrentForSession() {
    clearTimeout(state.previewTimer);
    analyzeEditor();
    return state.preview.error ? null : state.preview.compiled;
  }

  function failCompileSession(err) {
    cancelRunLoop();
    state.vm = null;
    state.compiled = null;
    state.mode = 'error';
    state.pauseReason = null;
    state.selectedFrame = 0;
    state.currentLine = null;
    state.skipBreakKey = null;
    state.runtimeError = null;
    state.diagnostic = err;
    state.consoleEntries = [];
    state.consoleSynced = 0;
    state.consoleRenderedCount = -1;
    state.varMemory.clear();
    state.elapsedMs = 0;
    state.runStartedAt = null;
    state.bytecodeSelectorSig = '';
    CanvasRenderer.clearScene();
    appendCompileErrorToConsole(err);
    renderAll({ revealLine: true, forceScroll: true, forceAst: true });
  }

  function beginSession(compiled, mode) {
    cancelRunLoop();
    state.compiled = compiled;
    state.vm = C.createVM(compiled.code, { maxSteps: 300000, maxFrames: 160 });
    state.mode = mode;
    state.pauseReason = null;
    state.skipBreakKey = null;
    state.selectedFrame = 0;
    state.runtimeError = null;
    state.diagnostic = null;
    state.consoleEntries = [];
    state.consoleSynced = 0;
    state.consoleRenderedCount = -1;
    state.varMemory.clear();
    state.elapsedMs = 0;
    state.runStartedAt = mode === 'running' ? performance.now() : null;
    state.lastHotRender = 0;
    state.bytecodeSelectorSig = '';
    const loc = state.vm.getLocation();
    state.currentLine = loc.line;
    CanvasRenderer.turtleVisible = mode !== 'finished';
    CanvasRenderer.bindScene(state.vm.scene);
    syncScene();
    renderAll({ revealLine: false, forceScroll: false, forceAst: false });
  }

  function startNewRun() {
    const compiled = compileCurrentForSession();
    if (!compiled) {
      failCompileSession(state.preview.error);
      return;
    }
    beginSession(compiled, 'running');
    state.raf = requestAnimationFrame(runTick);
  }

  function pauseAction(fromBreakpoint) {
    if (state.mode !== 'running' || !state.vm) return;
    cancelRunLoop();
    accountElapsed();
    state.mode = 'paused';
    state.pauseReason = fromBreakpoint ? 'breakpoint' : 'user';
    state.selectedFrame = 0;
    const loc = state.vm.getLocation();
    state.currentLine = loc.line;
    syncScene();
    renderAll({ revealLine: true, forceScroll: false, forceAst: false });
  }

  function completeSuccess() {
    const vm = state.vm;
    if (!vm) return;
    cancelRunLoop();
    accountElapsed();
    state.mode = 'finished';
    state.pauseReason = null;
    state.currentLine = null;
    state.selectedFrame = 0;
    state.skipBreakKey = null;
    state.runtimeError = null;
    syncConsole();
    state.consoleEntries.push({ kind: 'meta', text: '✓ 执行完成 · ' + fmtInt(vm.steps) + ' 步 · ' + fmtMs(getElapsed()) });
    syncScene();
    renderAll({ revealLine: false, forceScroll: true, forceAst: false });
  }

  function completeWithError(err) {
    const vm = state.vm;
    if (!vm) return;
    cancelRunLoop();
    accountElapsed();
    state.mode = 'error';
    state.pauseReason = null;
    state.runtimeError = err;
    state.currentLine = err.line;
    state.skipBreakKey = null;
    state.selectedFrame = 0;
    syncConsole();
    appendRuntimeErrorToConsole(err);
    syncScene();
    renderAll({ revealLine: true, forceScroll: true, forceAst: false });
  }

  function runTick() {
    state.raf = 0;
    if (state.mode !== 'running' || !state.vm) return;
    const vm = state.vm;
    const batch = stepsPerFrame(state.speed);
    for (let i = 0; i < batch; i++) {
      if (vm.frames.length) {
        const f = vm.frames[vm.frames.length - 1];
        const ins = f.code.instructions[f.ip];
        if (ins && f.code.lineEntries[f.ip] && state.breakpoints.has(ins.line)) {
          const key = f.id + ':' + f.code.id + ':' + f.ip;
          if (state.skipBreakKey === key) {
            state.skipBreakKey = null;
          } else {
            state.skipBreakKey = key;
            pauseAction(true);
            return;
          }
        }
      }
      if (!vm.step()) break;
    }
    if (state.mode !== 'running') return;
    syncConsole();
    syncScene();
    if (vm.failed) {
      completeWithError(vm.error);
      return;
    }
    if (vm.halted) {
      completeSuccess();
      return;
    }
    updateHotUI();
    state.raf = requestAnimationFrame(runTick);
  }

  function updateHotUI() {
    const vm = state.vm;
    if (!vm) return;
    const loc = vm.getLocation();
    state.currentLine = loc.line;
    updateCurrentLineDom();
    updateMetrics();
    const now = performance.now();
    if (now - state.lastHotRender >= 125) {
      state.lastHotRender = now;
      refreshTabBars();
      if (isPanelVisible('console')) renderConsolePanel({});
      if (isPanelVisible('variables')) renderVariablesPanel();
      if (isPanelVisible('bytecode')) renderBytecodePanel({ reveal: false });
    }
  }

  function continueAction() {
    if (state.mode === 'running' || !state.vm) {
      if (state.mode !== 'running') startNewRun();
      return;
    }
    if (state.mode === 'paused' && !state.vm.halted) {
      state.mode = 'running';
      state.pauseReason = null;
      state.runStartedAt = performance.now();
      updateStatusPill();
      updateToolbarButtons();
      state.raf = requestAnimationFrame(runTick);
      return;
    }
    startNewRun();
  }

  function startPausedSession() {
    cancelRunLoop();
    const compiled = compileCurrentForSession();
    if (!compiled) {
      failCompileSession(state.preview.error);
      return false;
    }
    beginSession(compiled, 'paused');
    state.pauseReason = 'step-start';
    return true;
  }

  function ensurePausedForStep() {
    if (state.mode === 'paused' && state.vm && !state.vm.halted) return true;
    return startPausedSession();
  }

  function currentExecLine(vm) {
    const top = getTopFrame(vm);
    if (!top) return vm.getLocation().line;
    const idx = Math.min(top.ip, Math.max(0, top.code.instructions.length - 1));
    const ins = top.code.instructions[idx];
    return ins ? ins.line : (top.lastLine || 1);
  }

  function finishManualStep() {
    const vm = state.vm;
    if (!vm) return;
    syncConsole();
    syncScene();
    if (vm.failed) {
      completeWithError(vm.error);
      return;
    }
    if (vm.halted) {
      completeSuccess();
      return;
    }
    state.mode = 'paused';
    state.pauseReason = 'step';
    state.skipBreakKey = null;
    state.selectedFrame = 0;
    const loc = vm.getLocation();
    state.currentLine = loc.line;
    renderAll({ revealLine: true, forceScroll: false, forceAst: false });
  }

  function stepIntoAction() {
    if (!ensurePausedForStep()) return;
    state.skipBreakKey = null;
    const vm = state.vm;
    const startDepth = vm.frames.length;
    const startLine = currentExecLine(vm);
    vm.step();
    while (!vm.halted) {
      const loc = vm.getLocation();
      if (vm.frames.length > startDepth) break;
      if (loc.line !== startLine) break;
      vm.step();
    }
    finishManualStep();
  }

  function stepOverAction() {
    if (!ensurePausedForStep()) return;
    state.skipBreakKey = null;
    const vm = state.vm;
    const baseDepth = vm.frames.length;
    const startLine = currentExecLine(vm);
    vm.step();
    let guard = 0;
    while (!vm.halted && guard < 1000000) {
      const depth = vm.frames.length;
      const loc = vm.getLocation();
      if (depth < baseDepth) break;
      if (depth === baseDepth && loc.line !== startLine) break;
      vm.step();
      guard += 1;
    }
    finishManualStep();
  }

  function stepOutAction() {
    if (!ensurePausedForStep()) return;
    state.skipBreakKey = null;
    const vm = state.vm;
    const baseDepth = vm.frames.length;
    if (baseDepth <= 1) {
      while (vm.step()) { /* run the root frame to completion */ }
      finishManualStep();
      return;
    }
    vm.step();
    let guard = 0;
    while (!vm.halted && vm.frames.length >= baseDepth && guard < 1000000) {
      vm.step();
      guard += 1;
    }
    finishManualStep();
  }

  function stopAction() {
    cancelRunLoop();
    clearTimeout(state.previewTimer);
    state.vm = null;
    state.compiled = null;
    state.mode = 'idle';
    state.pauseReason = null;
    state.selectedFrame = 0;
    state.currentLine = null;
    state.skipBreakKey = null;
    state.runtimeError = null;
    state.diagnostic = state.preview.error || null;
    state.consoleEntries = [];
    state.consoleSynced = 0;
    state.consoleRenderedCount = -1;
    state.varMemory.clear();
    state.elapsedMs = 0;
    state.runStartedAt = null;
    state.bytecodeSelectorSig = '';
    CanvasRenderer.clearScene();
    renderAll({ revealLine: false, forceScroll: false, forceAst: false });
  }

  function clearConsoleAction() {
    if (state.vm) state.vm.output.length = 0;
    state.consoleSynced = 0;
    state.consoleEntries = [];
    state.consoleRenderedCount = -1;
    renderConsolePanel({ forceScroll: true });
    refreshTabBars();
  }

  /* ======================================================================
   * Chrome / status / metrics
   * ==================================================================== */
  function updateStatusPill() {
    const mode = state.mode;
    staticEls.app.dataset.state = mode;
    let cls = 'status-pill';
    let label = '就绪';
    if (mode === 'running') { cls += ' status-running'; label = '运行中'; }
    else if (mode === 'paused') {
      cls += ' status-paused';
      label = state.pauseReason === 'breakpoint' ? '命中断点' : '已暂停';
    } else if (mode === 'finished') { cls += ' status-finished'; label = '已完成'; }
    else if (mode === 'error') {
      cls += ' status-error';
      label = state.runtimeError ? '运行错误' : '编译错误';
    } else { cls += ' status-idle'; label = '就绪'; }
    staticEls.runStatus.className = cls;
    staticEls.statusText.textContent = label;
  }

  function updateToolbarButtons() {
    const running = state.mode === 'running';
    staticEls.btnRun.disabled = false;
    staticEls.btnPause.disabled = !running;
    staticEls.btnStepOver.disabled = running;
    staticEls.btnStepInto.disabled = running;
    staticEls.btnStepOut.disabled = running;
    staticEls.btnContinue.disabled = running;
    staticEls.btnStop.disabled = state.mode === 'idle' && !state.vm && state.consoleEntries.length === 0;
  }

  function updateMetrics() {
    const vm = state.vm;
    staticEls.metricSteps.textContent = fmtInt(vm ? vm.steps : 0);
    staticEls.metricDepth.textContent = String(vm ? vm.frames.length : 0);
    staticEls.metricTime.textContent = fmtMs(getElapsed());
  }

  function updateSpeedUI() {
    state.speed = Number(staticEls.speedRange.value) || 8;
    staticEls.speedOut.textContent = state.speed + ' 档 · ' + fmtInt(stepsPerFrame(state.speed));
  }

  function renderChrome() {
    updateStatusPill();
    updateToolbarButtons();
    updateMetrics();
    updateDiagnosticSummary();
    updateBreakpointUI();
    renderEditorMarks();
    updateCursor();
    refreshTabBars();
    updateSpeedUI();
  }

  function renderPanel(id, opts) {
    if (id === 'canvas') renderCanvasPanel();
    else if (id === 'variables') renderVariablesPanel();
    else if (id === 'bytecode') renderBytecodePanel(opts || {});
    else if (id === 'ast') renderAstPanel(opts || {});
    else if (id === 'console') renderConsolePanel(opts || {});
  }

  function renderVisiblePanels(opts) {
    for (const id of PANEL_ORDER) {
      if (isPanelVisible(id)) renderPanel(id, opts || {});
    }
  }

  function renderAll(opts) {
    const options = opts || {};
    syncConsole();
    syncScene();
    renderChrome();
    renderVisiblePanels(options);
    if (options.revealLine && (state.runtimeError || state.diagnostic)) {
      const line = state.runtimeError ? state.runtimeError.line : state.diagnostic.line;
      revealSourceLine(line);
    }
  }

  /* ======================================================================
   * Examples
   * ==================================================================== */
  function updateExampleButtons() {
    document.querySelectorAll('.example-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.example) === state.exampleIndex);
    });
  }

  function loadExample(index, autorun) {
    const ex = C.EXAMPLES[index];
    if (!ex) return;
    cancelRunLoop();
    clearTimeout(state.previewTimer);
    state.exampleIndex = index;
    state.code = ex.code;
    state.breakpoints.clear();
    state.preview = { ast: null, tokens: null, compiled: null, error: null };
    state.diagnostic = null;
    state.runtimeError = null;
    state.isAnalyzing = false;
    state.vm = null;
    state.compiled = null;
    state.mode = 'idle';
    state.pauseReason = null;
    state.selectedFrame = 0;
    state.currentLine = null;
    state.skipBreakKey = null;
    state.consoleEntries = [];
    state.consoleSynced = 0;
    state.consoleRenderedCount = -1;
    state.varMemory.clear();
    state.elapsedMs = 0;
    state.runStartedAt = null;
    state.bytecodeSelect = 'follow';
    state.bytecodeSelectorSig = '';
    state.bytecodeSignature = '';
    state.astRenderedVersion = -1;
    CanvasRenderer.clearScene();
    updateExampleButtons();
    updateEditorSource();
    analyzeEditor();
    updateExampleButtons();
    syncScene();
    renderChrome();
    renderVisiblePanels({ forceAst: true });
    if (autorun) startNewRun();
  }

  /* ======================================================================
   * Plain textarea editor key behavior
   * ==================================================================== */
  function replaceSelection(text) {
    const ed = ui.editor;
    const start = ed.selectionStart;
    const end = ed.selectionEnd;
    ed.setRangeText(text, start, end, 'end');
    handleEditorInput();
  }

  function handleEditorKeyDown(event) {
    if (event.key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      replaceSelection('  ');
      return;
    }
    if (event.key === '}' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const ed = ui.editor;
      if (ed.selectionStart === ed.selectionEnd) {
        const val = ed.value;
        const start = ed.selectionStart;
        const lineStart = val.lastIndexOf('\n', start - 1) + 1;
        const before = val.slice(lineStart, start);
        if (before.length >= 2 && /^ +$/.test(before) && before.slice(-2) === '  ') {
          event.preventDefault();
          ed.setRangeText('}', start - 2, start, 'end');
          handleEditorInput();
          return;
        }
      }
    }
    if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      const ed = ui.editor;
      const val = ed.value;
      const start = ed.selectionStart;
      const lineStart = val.lastIndexOf('\n', start - 1) + 1;
      const before = val.slice(lineStart, start);
      const m = before.match(/^[ \t]*/);
      let indent = m ? m[0] : '';
      if (/[{(]\s*$/.test(before)) indent += '  ';
      ed.setRangeText('\n' + indent, start, ed.selectionEnd, 'end');
      handleEditorInput();
    }
  }

  /* ======================================================================
   * Events & initialization
   * ==================================================================== */
  function bindEvents() {
    staticEls.btnRun.addEventListener('click', startNewRun);
    staticEls.btnPause.addEventListener('click', () => pauseAction(false));
    staticEls.btnStepOver.addEventListener('click', stepOverAction);
    staticEls.btnStepInto.addEventListener('click', stepIntoAction);
    staticEls.btnStepOut.addEventListener('click', stepOutAction);
    staticEls.btnContinue.addEventListener('click', continueAction);
    staticEls.btnStop.addEventListener('click', stopAction);

    staticEls.speedRange.addEventListener('input', updateSpeedUI);

    ui.editor.addEventListener('input', handleEditorInput);
    ui.editor.addEventListener('keydown', handleEditorKeyDown);
    ui.editor.addEventListener('scroll', updateOverlayPositions);
    ui.editor.addEventListener('click', updateCursor);
    ui.editor.addEventListener('keyup', updateCursor);
    ui.editor.addEventListener('select', updateCursor);

    ui.gutterInner.addEventListener('click', (event) => {
      const btn = event.target.closest('.gutter-line');
      if (!btn) return;
      toggleBreakpoint(Number(btn.dataset.line));
    });
    staticEls.clearBreakpoints.addEventListener('click', () => {
      state.breakpoints.clear();
      renderGutter();
      renderErrorLayer();
      updateBreakpointUI();
      updateOverlayPositions();
    });

    staticEls.primaryTabs.addEventListener('click', (event) => {
      const btn = event.target.closest('.view-tab');
      if (btn) switchTab('primary', btn.dataset.tab);
    });
    staticEls.secondaryTabs.addEventListener('click', (event) => {
      const btn = event.target.closest('.view-tab');
      if (btn) switchTab('secondary', btn.dataset.tab);
    });
    staticEls.splitToggle.addEventListener('click', toggleSplit);

    document.querySelectorAll('.example-btn').forEach((btn) => {
      btn.addEventListener('click', () => loadExample(Number(btn.dataset.example), true));
    });

    ui.btnRepaint.addEventListener('click', () => {
      CanvasRenderer.layout(true);
      if (CanvasRenderer.scene) CanvasRenderer.redrawAll();
      updateCanvasChips();
    });
    ui.btnClearConsole.addEventListener('click', clearConsoleAction);

    ui.variablesBody.addEventListener('click', (event) => {
      const btn = event.target.closest('.frame-row');
      if (!btn) return;
      state.selectedFrame = Number(btn.dataset.framePos) || 0;
      renderVariablesPanel();
    });

    ui.bytecodeSelect.addEventListener('change', () => {
      state.bytecodeSelect = ui.bytecodeSelect.value;
      renderBytecodePanel({ reveal: true });
      refreshTabBars();
    });

    ui.astExpand.addEventListener('click', () => {
      ui.astTree.querySelectorAll('details').forEach((d) => { d.open = true; });
    });
    ui.astCollapse.addEventListener('click', () => {
      ui.astTree.querySelectorAll('details').forEach((d) => { d.open = false; });
    });

    staticEls.manualBtn.addEventListener('click', () => {
      staticEls.manualOverlay.hidden = false;
      staticEls.manualClose.focus();
    });
    staticEls.manualClose.addEventListener('click', () => {
      staticEls.manualOverlay.hidden = true;
      staticEls.manualBtn.focus();
    });
    staticEls.manualOverlay.addEventListener('click', (event) => {
      if (event.target === staticEls.manualOverlay) {
        staticEls.manualOverlay.hidden = true;
        staticEls.manualBtn.focus();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (!staticEls.manualOverlay.hidden) {
          staticEls.manualOverlay.hidden = true;
          staticEls.manualBtn.focus();
          event.preventDefault();
        }
        return;
      }
      if (!staticEls.manualOverlay.hidden) return;
      const ctrl = event.ctrlKey || event.metaKey;
      if (ctrl && event.key === 'Enter') {
        event.preventDefault();
        startNewRun();
      } else if (event.key === 'F5') {
        event.preventDefault();
        continueAction();
      } else if (event.key === 'F10') {
        event.preventDefault();
        stepOverAction();
      } else if (event.key === 'F11') {
        event.preventDefault();
        if (event.shiftKey) stepOutAction();
        else stepIntoAction();
      }
    });

    window.addEventListener('resize', () => {
      updateOverlayPositions();
    });
  }

  function initIDE() {
    cacheStatic();
    buildPanels();
    CanvasRenderer.init(ui.canvasWrap, ui.stageFrame, ui.stageCanvas, ui.turtleCanvas);
    bindEvents();
    updateSpeedUI();
    CanvasRenderer.layout(false);
    mountPanels();
    loadExample(0, true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initIDE);
  } else {
    initIDE();
  }
})();