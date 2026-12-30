/* ============================================================================
 * GitGraph Playground · 交互与渲染（阶段三）
 * 终端 / 快捷按钮 / SVG 动画提交树 / 缩放平移 / 悬停详情 / 关卡实时判定 / 过关徽章
 * 纯原生 JS，无任何外部库依赖。
 * ========================================================================== */
(function () {
  'use strict';

  const GG = window.GG;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  /* ------------------------------- 小工具 ------------------------------- */

  const $ = function (id) { return document.getElementById(id); };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function lerp(a, b, t) { return a + (b - a) * t; }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function hexToRgb(hex) {
    const h = String(hex || '#38bdf8').replace('#', '');
    const full = h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h;
    return {
      r: parseInt(full.slice(0, 2), 16) || 0,
      g: parseInt(full.slice(2, 4), 16) || 0,
      b: parseInt(full.slice(4, 6), 16) || 0
    };
  }

  function hexToRgba(hex, alpha) {
    const c = hexToRgb(hex);
    return 'rgba(' + c.r + ', ' + c.g + ', ' + c.b + ', ' + alpha + ')';
  }

  /** 把前景色按 ratio 混入底色，返回不透明的 #rrggbb（避免连线从徽章背后透出来）。 */
  function mixHex(fgHex, bgHex, ratio) {
    const a = hexToRgb(fgHex);
    const b = hexToRgb(bgHex);
    const to2 = function (v) { return clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0'); };
    return '#' +
      to2(b.r + (a.r - b.r) * ratio) +
      to2(b.g + (a.g - b.g) * ratio) +
      to2(b.b + (a.b - b.b) * ratio);
  }

  function el(tag, attrs) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'html') node.innerHTML = v;
        else if (k.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, v);
      }
    }
    for (let i = 2; i < arguments.length; i++) appendChildren(node, arguments[i]);
    return node;
  }

  function appendChildren(node, child) {
    if (child == null || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { appendChildren(node, c); }); return; }
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }

  function svgEl(tag, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) {
        const v = attrs[k];
        if (v == null) continue;
        if (k === 'text') node.textContent = v;
        else node.setAttribute(k, v);
      }
    }
    for (let i = 2; i < arguments.length; i++) appendChildren(node, arguments[i]);
    return node;
  }

  /* ------------------------------- DOM 引用 ------------------------------- */

  const dom = {
    modeTabs: $('modeTabs'),
    missionCard: $('missionCard'),
    terminalPanel: $('terminalPanel'),
    terminalOutput: $('terminalOutput'),
    termBranch: $('termBranch'),
    clearBtn: $('clearBtn'),
    quickBar: $('quickBar'),
    quickPopover: $('quickPopover'),
    inputForm: $('inputForm'),
    inputPrompt: $('inputPrompt'),
    cmdInput: $('cmdInput'),
    runBtn: $('runBtn'),
    canvasPanel: $('canvasPanel'),
    svgWrap: $('svgWrap'),
    graphSvg: $('graphSvg'),
    viewport: $('viewport'),
    edgeLayer: $('edgeLayer'),
    nodeLayer: $('nodeLayer'),
    refLayer: $('refLayer'),
    fxLayer: $('fxLayer'),
    canvasHud: $('canvasHud'),
    targetCard: $('targetCard'),
    targetPreview: $('targetPreview'),
    targetLegend: $('targetLegend'),
    targetNote: $('targetNote'),
    zoomOut: $('zoomOut'),
    zoomIn: $('zoomIn'),
    zoomLabel: $('zoomLabel'),
    zoomFit: $('zoomFit'),
    tooltip: $('tooltip'),
    toast: $('toast'),
    passModal: $('passModal'),
    passTitle: $('passTitle'),
    passMsg: $('passMsg'),
    passChecks: $('passChecks'),
    passNext: $('passNext'),
    passStay: $('passStay'),
    confetti: $('confetti')
  };

  /* ------------------------------- 全局状态 ------------------------------- */

  const engine = new GG.GitEngine();
  let currentMode = 'sandbox'; // 'sandbox' | 1 | 2 | 3 | 4
  let currentLevel = null;
  let currentCtx = null;
  let levelPassed = false;
  let modalOpen = false;
  let passNextTarget = 'sandbox';

  const PROGRESS_KEY = 'gg-playground-progress-v1';
  let progress = loadProgress();

  const view = { tx: 0, ty: 0, k: 1 };
  let autoFit = true;
  let viewAnim = null;
  let layoutAnim = null;
  let currentLayout = null;
  let tooltipHash = null;

  const nodeEls = new Map(); // hash -> visual entry
  const refEls = new Map();  // ref key -> visual entry
  const edgeEls = new Map(); // edge key -> visual entry

  const cmdHistory = [];
  let histIdx = 0;
  let draftInput = '';
  let suppressClick = false;

  /* ---------------------------- 文本测量与布局配置 ---------------------------- */

  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');

  function measureText(text, size, weight) {
    try {
      measureCtx.font = (weight || 600) + ' ' + size + 'px "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      return measureCtx.measureText(String(text)).width;
    } catch (e) {
      return String(text).length * size * 0.6;
    }
  }

  const MAIN_LAYOUT_OPTS = {
    nodeR: 23,
    laneGap: 100,
    minColGap: 128,
    padX: 40,
    padY: 28,
    labelGap: 14,
    tailGap: 34,
    refScale: 1,
    measure: measureText
  };

  const PREVIEW_LAYOUT_OPTS = {
    nodeR: 10,
    laneGap: 46,
    minColGap: 50,
    padX: 18,
    padY: 16,
    includeRefs: false
  };

  /* ================================ 终端输出 ================================ */

  const MAX_OUTPUT_LINES = 700;

  function trimOutput() {
    while (dom.terminalOutput.childNodes.length > MAX_OUTPUT_LINES) {
      dom.terminalOutput.removeChild(dom.terminalOutput.firstChild);
    }
  }

  function scrollTerminal() {
    dom.terminalOutput.scrollTop = dom.terminalOutput.scrollHeight;
  }

  function appendLine(type, text) {
    const div = document.createElement('div');
    div.className = 'line line-' + type;
    div.textContent = text;
    dom.terminalOutput.appendChild(div);
    trimOutput();
    scrollTerminal();
    return div;
  }

  function appendEcho(cmd) {
    const div = document.createElement('div');
    div.className = 'line line-echo';
    const p = document.createElement('span');
    p.className = 'echo-prompt';
    p.textContent = '$';
    const t = document.createElement('span');
    t.className = 'echo-text';
    t.textContent = cmd;
    div.append(p, t);
    dom.terminalOutput.appendChild(div);
    trimOutput();
    scrollTerminal();
  }

  function appendGap() {
    const div = document.createElement('div');
    div.className = 'line line-gap';
    dom.terminalOutput.appendChild(div);
  }

  function appendLines(lines) {
    if (!lines || !lines.length) return;
    for (const l of lines) {
      if (l && l.text === '') { appendGap(); continue; }
      appendLine(l.type || 'info', l.text == null ? '' : l.text);
    }
  }

  function clearTerminal() {
    dom.terminalOutput.replaceChildren();
  }

  /* ================================ 命令执行 ================================ */

  function pushCmdHistory(cmd) {
    if (!cmd) return;
    if (cmdHistory[cmdHistory.length - 1] !== cmd) cmdHistory.push(cmd);
    if (cmdHistory.length > 120) cmdHistory.shift();
    histIdx = cmdHistory.length;
    draftInput = '';
  }

  function executeCommand(raw) {
    const text = String(raw == null ? '' : raw).trim();
    if (!text) return;
    hideTooltip();
    if (text === 'clear' || text === 'cls') {
      clearTerminal();
      dom.cmdInput.value = '';
      dom.cmdInput.focus({ preventScroll: true });
      return;
    }
    closeQuickPopover();
    appendEcho(text);
    pushCmdHistory(text);

    const res = engine.exec(text);
    if (res && res.clear) {
      clearTerminal();
    } else if (res) {
      appendLines(res.lines);
    }
    dom.cmdInput.value = '';
    histIdx = cmdHistory.length;
    draftInput = '';

    if (res && res.changed) {
      renderGraph();
      updateHud();
      updatePrompt();
      updateChecklist();
    }
    window.__gg.lastResult = res;
    dom.cmdInput.focus({ preventScroll: true });
  }

  /* ================================ 模式与关卡 ================================ */

  function loadProgress() {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      const arr = JSON.parse(raw || '[]');
      const completed = {};
      if (Array.isArray(arr)) {
        for (const id of arr) {
          if (GG.getLevel(Number(id))) completed[Number(id)] = true;
        }
      }
      return { completed: completed };
    } catch (e) {
      return { completed: {} };
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(Object.keys(progress.completed).map(Number)));
    } catch (e) { /* ignore */ }
  }

  function renderModeTabs() {
    dom.modeTabs.replaceChildren();
    const items = [{ mode: 'sandbox', num: '∞', label: '自由沙盒' }].concat(
      GG.LEVELS.map(function (l) { return { mode: l.id, num: String(l.id), label: l.short }; })
    );
    for (const item of items) {
      const active = item.mode === currentMode;
      const done = item.mode !== 'sandbox' && !!progress.completed[item.mode];
      const btn = el('button', {
        type: 'button',
        class: 'mode-tab' + (active ? ' active' : '') + (done ? ' done' : ''),
        'data-mode': String(item.mode),
        'aria-pressed': active ? 'true' : 'false',
        title: item.mode === 'sandbox' ? '自由沙盒模式' : (GG.getLevel(item.mode).eyebrow + ' · ' + GG.getLevel(item.mode).title)
      });
      btn.append(el('span', { class: 'tab-num', text: item.num }), document.createTextNode(item.label));
      if (done) btn.append(el('span', { class: 'tab-check', text: '✓' }));
      btn.addEventListener('click', function () {
        if (item.mode === currentMode) return;
        loadMode(item.mode);
      });
      dom.modeTabs.appendChild(btn);
    }
  }

  function renderMission() {
    if (currentMode === 'sandbox') {
      dom.missionCard.innerHTML =
        '<div class="mission-eyebrow"><span>FREE SANDBOX</span><span>自由探索</span></div>' +
        '<h2 class="mission-title">自由沙盒模式</h2>' +
        '<p class="mission-story">这里没有标准答案。预设仓库中 <span class="kbd">main</span> 与 <span class="kbd">feature/login</span> 已从「feat: 搭建首页布局」分叉，并打好了 <span class="kbd">v0.1.0</span> 标签——随便折腾，随时 <span class="kbd">undo</span> 后悔。</p>' +
        '<ul class="sandbox-tips">' +
          '<li><span class="tip-bullet">01</span><span>切到功能分支并提交：<span class="kbd">git checkout feature/login</span> → <span class="kbd">git commit -m "完成注册页"</span></span></li>' +
          '<li><span class="tip-bullet">02</span><span>回到主干合并：<span class="kbd">git checkout main</span> → <span class="kbd">git merge feature/login</span></span></li>' +
          '<li><span class="tip-bullet">03</span><span>体验进阶操作：<span class="kbd">git rebase main</span>、<span class="kbd">git cherry-pick &lt;哈希&gt;</span>、<span class="kbd">git reset --hard HEAD~1</span>、<span class="kbd">git revert &lt;哈希&gt;</span></span></li>' +
        '</ul>' +
        '<div class="mission-actions"><button type="button" class="btn ghost small" id="resetMissionBtn">↺ 重置沙盒</button><span class="kbd">help</span><span class="quick-sub">查看全部命令</span></div>';
      const btn = $('resetMissionBtn');
      if (btn) btn.addEventListener('click', function () { loadMode('sandbox'); });
      return;
    }

    const level = currentLevel;
    const dots = GG.LEVELS.map(function (l) {
      return '<i class="' + (progress.completed[l.id] ? 'on' : '') + '"></i>';
    }).join('');
    const hints = level.hints.map(function (h) { return '<li>' + escapeHtml(h) + '</li>'; }).join('');
    dom.missionCard.innerHTML =
      '<div class="mission-eyebrow"><span>' + escapeHtml(level.eyebrow) + '</span><span class="progress-dots">' + dots + '</span></div>' +
      '<h2 class="mission-title">' + escapeHtml(level.title) + '</h2>' +
      '<p class="mission-story">' + escapeHtml(level.story) + '</p>' +
      '<div class="mission-objective"><b>目标：</b>' + escapeHtml(level.objective) + '</div>' +
      '<ul class="checklist" id="checklist"></ul>' +
      '<div class="mission-actions">' +
        '<button type="button" class="btn gold-ghost small" id="hintBtn">💡 展开提示</button>' +
        '<button type="button" class="btn ghost small" id="resetMissionBtn">↺ 重置本关</button>' +
      '</div>' +
      '<ol class="hints" id="hintsList" hidden>' + hints + '</ol>';
    const hintBtn = $('hintBtn');
    const hintsList = $('hintsList');
    hintBtn.addEventListener('click', function () {
      const show = hintsList.hidden;
      hintsList.hidden = !show;
      hintBtn.textContent = show ? '💡 收起提示' : '💡 展开提示';
    });
    $('resetMissionBtn').addEventListener('click', function () { loadMode(currentMode); });
    updateChecklist(true);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  function updateChecklist(silent) {
    if (!currentLevel) return;
    const ul = $('checklist');
    if (!ul) return;
    let checks = [];
    try {
      checks = currentLevel.checks(engine.repo, currentCtx) || [];
    } catch (e) {
      checks = [];
    }
    ul.replaceChildren();
    for (const c of checks) {
      const li = el('li', { class: c.done ? 'done' : '' });
      const ico = el('span', { class: 'check-ico', text: c.done ? '✓' : '' });
      const txt = el('span', { text: c.label });
      li.append(ico, txt);
      ul.appendChild(li);
    }
    const allDone = checks.length > 0 && checks.every(function (c) { return c.done; });
    if (allDone && !levelPassed) {
      levelPassed = true;
      onLevelPassed(currentLevel, checks);
    } else if (!allDone) {
      levelPassed = false;
    }
  }

  function updateProgressDots() {
    const dots = dom.missionCard.querySelectorAll('.progress-dots i');
    GG.LEVELS.forEach(function (l, i) {
      if (dots[i]) dots[i].classList.toggle('on', !!progress.completed[l.id]);
    });
  }

  function onLevelPassed(level, checks) {
    progress.completed[level.id] = true;
    saveProgress();
    renderModeTabs();
    updateProgressDots();
    appendLine('accent', '🏆 关卡通过！' + level.title + ' ✓');
    appendLine('success', level.encouragement);
    showPassModal(level, checks);
  }

  function showPassModal(level, checks) {
    dom.passTitle.textContent = '关卡通过！';
    dom.passMsg.textContent = level.encouragement;
    dom.passChecks.replaceChildren();
    for (const c of checks) {
      const row = el('div', { class: 'pc-row' });
      row.append(el('span', { class: 'pc-ico', text: '✓' }), el('span', { text: c.label }));
      dom.passChecks.appendChild(row);
    }
    const next = GG.LEVELS.find(function (l) { return l.id === level.id + 1; });
    passNextTarget = next ? next.id : 'sandbox';
    dom.passNext.textContent = next ? '进入第 ' + next.id + ' 关 →' : '返回自由沙盒 →';

    dom.confetti.replaceChildren();
    const colors = ['#38bdf8', '#a78bfa', '#fbbf24', '#34d399', '#fb7185', '#fb923c', '#f472b6'];
    for (let i = 0; i < 30; i++) {
      const p = document.createElement('span');
      p.className = 'confetti-piece';
      p.style.left = (Math.random() * 100).toFixed(1) + '%';
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 0.45).toFixed(2) + 's';
      p.style.width = (5 + Math.random() * 5).toFixed(1) + 'px';
      p.style.height = (9 + Math.random() * 8).toFixed(1) + 'px';
      dom.confetti.appendChild(p);
    }
    clearTimeout(showPassModal._timer);
    dom.passModal.hidden = false;
    modalOpen = true;
    // 强制下一帧再加 show，触发过渡
    void dom.passModal.offsetWidth;
    dom.passModal.classList.add('show');
    try { dom.passNext.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }

  function hidePassModal() {
    if (!modalOpen && dom.passModal.hidden) return;
    modalOpen = false;
    dom.passModal.classList.remove('show');
    clearTimeout(hidePassModal._timer);
    hidePassModal._timer = setTimeout(function () {
      if (!modalOpen) {
        dom.passModal.hidden = true;
        dom.confetti.replaceChildren();
      }
    }, 260);
  }

  function printModeBanner() {
    if (currentMode === 'sandbox') {
      appendLine('banner-title', 'GitGraph Playground · 自由沙盒');
      appendLine('banner-sub', '真实 Git DAG 引擎已就绪 · 单文件零依赖 · 输入 help 查看完整命令手册');
      appendGap();
      appendLine('info', '预设仓库：main 与 feature/login 从「feat: 搭建首页布局」分叉，另有标签 v0.1.0。');
      appendLine('hint', '试试：git checkout feature/login → git commit -m "完成注册页" → git checkout main → git merge feature/login');
      appendLine('muted', '也可以：git rebase main / git cherry-pick <hash> / git reset --hard HEAD~1 / git revert <hash> / undo');
      appendLine('muted', '提示：↑ ↓ 翻历史 · Tab 补全 · 点击画布节点填哈希 · 左侧快捷按钮一键执行');
      appendGap();
    } else {
      appendLine('banner-title', '第 ' + currentLevel.id + ' 关 · ' + currentLevel.title);
      appendLine('banner-sub', '完成左侧清单中的全部目标即可过关；每执行一条命令都会实时对比目标拓扑。');
      appendLine('hint', '提示：点击画布上的提交节点可把短哈希填入输入框；需要参考步骤时展开左侧「提示」。');
      appendGap();
    }
  }

  function loadMode(mode) {
    closeQuickPopover();
    hideTooltip();
    if (modalOpen) hidePassModal();
    currentMode = mode;
    levelPassed = false;
    clearGraphDom();

    if (mode === 'sandbox') {
      currentLevel = null;
      currentCtx = null;
      engine.loadRepo(GG.SANDBOX.build());
      dom.targetCard.hidden = true;
    } else {
      currentLevel = GG.getLevel(mode);
      const setup = currentLevel.setup();
      engine.loadRepo(setup.repo);
      currentCtx = setup.ctx;
      dom.targetCard.hidden = false;
      renderTargetPreview(currentLevel);
    }

    autoFit = true;
    cancelViewTween();
    renderModeTabs();
    renderMission();
    clearTerminal();
    printModeBanner();
    updateHud();
    updatePrompt();
    renderGraph({ initial: true, baseDelay: 42 });
    dom.cmdInput.focus({ preventScroll: true });
  }

  /* ============================ 目标拓扑缩略图 ============================ */

  function renderTargetPreview(level) {
    const goal = GG.buildGoalRepo(level);
    const layout = GG.computeLayout(goal, PREVIEW_LAYOUT_OPTS);
    const svg = dom.targetPreview;
    svg.replaceChildren();
    const b = layout.bounds;
    const pad = 12;
    svg.setAttribute('viewBox',
      (b.minX - pad).toFixed(1) + ' ' + (b.minY - pad).toFixed(1) + ' ' +
      Math.max(1, b.maxX - b.minX + pad * 2).toFixed(1) + ' ' +
      Math.max(1, b.maxY - b.minY + pad * 2).toFixed(1));

    const nodeMap = {};
    for (const n of layout.nodes) nodeMap[n.hash] = n;

    // 边
    for (const e of layout.edges) {
      const a = nodeMap[e.from], c = nodeMap[e.to];
      if (!a || !c) continue;
      svg.appendChild(svgEl('path', {
        d: GG.edgePath(a.x, a.y, c.x, c.y),
        fill: 'none',
        stroke: c.dangling ? '#475569' : e.color,
        'stroke-width': 2.3,
        'stroke-linecap': 'round',
        opacity: c.dangling ? 0.55 : 0.9,
        'stroke-dasharray': c.dangling ? '4 5' : null
      }));
    }
    // 节点
    for (const n of layout.nodes) {
      const g = svgEl('g', { transform: 'translate(' + n.x + ' ' + n.y + ')' });
      if (n.dangling) {
        g.appendChild(svgEl('circle', { r: 10, fill: '#0f1728', stroke: '#475569', 'stroke-width': 1.8, 'stroke-dasharray': '3 2.6' }));
      } else {
        g.appendChild(svgEl('circle', { r: 10, fill: '#0c1426', stroke: n.color, 'stroke-width': 2.2 }));
        g.appendChild(svgEl('circle', { r: 4.2, fill: n.color, opacity: 0.9 }));
      }
      if (n.isHead) {
        g.appendChild(svgEl('circle', { r: 15.5, fill: 'none', stroke: '#fbbf24', 'stroke-width': 1.6, 'stroke-dasharray': '3.5 3.5' }));
      }
      svg.appendChild(g);
    }

    // 图例
    dom.targetLegend.replaceChildren();
    const head = GG.getHeadInfo(goal);
    const names = Object.keys(goal.branches).slice().sort(function (a, b2) {
      const ca = head.attached && head.branch === a ? 0 : 1;
      const cb = head.attached && head.branch === b2 ? 0 : 1;
      return ca - cb;
    });
    for (const name of names) {
      const tip = goal.branches[name];
      const c = goal.commits[tip];
      const lane = layout.laneOf[tip];
      const row = el('div', { class: 'tl-row' });
      if (head.attached && head.branch === name) {
        row.append(el('span', { class: 'tl-dot gold', text: 'HEAD*' }), el('span', { class: 'tl-arrow', text: '➤' }));
      }
      row.append(
        el('span', { class: 'tl-dot', style: 'background:' + GG.laneColor(lane) }),
        el('span', { class: 'tl-name', text: name }),
        el('span', { class: 'tl-arrow', text: '→' }),
        el('span', { class: 'tl-msg', text: c ? c.message : '' })
      );
      dom.targetLegend.appendChild(row);
    }
    for (const name of Object.keys(goal.tags)) {
      const tip = goal.tags[name];
      const c = goal.commits[tip];
      const row = el('div', { class: 'tl-row' });
      row.append(
        el('span', { class: 'tl-dot', style: 'background:#fcd34d' }),
        el('span', { class: 'tl-name', text: '⚑ ' + name }),
        el('span', { class: 'tl-arrow', text: '→' }),
        el('span', { class: 'tl-msg', text: c ? c.message : '' })
      );
      dom.targetLegend.appendChild(row);
    }
    if (!head.attached) {
      const row = el('div', { class: 'tl-row' });
      const c = goal.commits[head.hash];
      row.append(
        el('span', { class: 'tl-dot gold', text: 'HEAD*' }),
        el('span', { class: 'tl-name', text: '游离' }),
        el('span', { class: 'tl-arrow', text: '→' }),
        el('span', { class: 'tl-msg', text: c ? c.message : '' })
      );
      dom.targetLegend.appendChild(row);
    }
    const danglingCount = layout.nodes.filter(function (n) { return n.dangling; }).length;
    dom.targetNote.textContent = danglingCount
      ? '灰色虚线节点是应被灰显的悬空旧提交（共 ' + danglingCount + ' 个）。把左侧仓库整理成这个拓扑即可过关，每步实时判定。'
      : '把左侧仓库整理成这个拓扑即可过关；每执行一条命令都会实时对比判定。';
  }

  /* ================================ 画布渲染 ================================ */

  function applyView() {
    dom.viewport.setAttribute('transform',
      'translate(' + view.tx.toFixed(2) + ' ' + view.ty.toFixed(2) + ') scale(' + view.k.toFixed(4) + ')');
    dom.zoomLabel.textContent = Math.round(view.k * 100) + '%';
  }

  function cancelViewTween() {
    if (viewAnim) {
      cancelAnimationFrame(viewAnim);
      viewAnim = null;
    }
  }

  function cancelLayoutTween() {
    if (layoutAnim) {
      cancelAnimationFrame(layoutAnim);
      layoutAnim = null;
    }
  }

  function startViewTween(target, dur) {
    cancelViewTween();
    const from = { tx: view.tx, ty: view.ty, k: view.k };
    const t0 = performance.now();
    const step = function (now) {
      const t = Math.min(1, (now - t0) / dur);
      const e = easeInOutCubic(t);
      view.tx = lerp(from.tx, target.tx, e);
      view.ty = lerp(from.ty, target.ty, e);
      view.k = lerp(from.k, target.k, e);
      applyView();
      if (t < 1) viewAnim = requestAnimationFrame(step);
      else viewAnim = null;
    };
    viewAnim = requestAnimationFrame(step);
  }

  function computeFit(layout) {
    const w = dom.svgWrap.clientWidth;
    const h = dom.svgWrap.clientHeight;
    if (!w || !h || !layout || !layout.nodes.length) return null;
    const isLevel = currentMode !== 'sandbox';
    const leftPad = 46, rightPad = 46;
    const topPad = isLevel ? 104 : 70;
    const bottomPad = isLevel ? 62 : 70;
    const availW = Math.max(160, w - leftPad - rightPad);
    const availH = Math.max(120, h - topPad - bottomPad);
    const b = layout.bounds;
    const bw = Math.max(1, b.maxX - b.minX);
    const bh = Math.max(1, b.maxY - b.minY);
    let k = Math.min(availW / bw, availH / bh);
    k = clamp(k, 0.42, 1.18);
    const cx = leftPad + availW / 2;
    const cy = topPad + availH / 2;
    return {
      k: k,
      tx: cx - k * (b.minX + b.maxX) / 2,
      ty: cy - k * (b.minY + b.maxY) / 2
    };
  }

  function fitView(animate, layout) {
    layout = layout || currentLayout;
    const target = computeFit(layout);
    if (!target) return;
    if (!animate) {
      cancelViewTween();
      view.tx = target.tx;
      view.ty = target.ty;
      view.k = target.k;
      applyView();
    } else {
      startViewTween(target, 460);
    }
  }

  function clearGraphDom() {
    cancelLayoutTween();
    cancelViewTween();
    hideTooltip();
    dom.edgeLayer.replaceChildren();
    dom.nodeLayer.replaceChildren();
    dom.refLayer.replaceChildren();
    dom.fxLayer.replaceChildren();
    nodeEls.clear();
    refEls.clear();
    edgeEls.clear();
    currentLayout = null;
  }

  /* ------------------------------ 节点 DOM ------------------------------ */

  function createNodeEntry(n, delay) {
    const g = svgEl('g', { class: 'node is-new', 'data-hash': n.hash });
    g.style.setProperty('--c', n.color);
    g.style.setProperty('--delay', delay + 'ms');
    const inner = svgEl('g', { class: 'node-inner' });
    const glow = svgEl('circle', { class: 'node-glow', r: 24 });
    const headRing = svgEl('circle', { class: 'head-ring', r: 30.5 });
    const ring = svgEl('circle', { class: 'node-ring', r: 23 });
    const core = svgEl('circle', { class: 'node-core', r: 20.2 });
    const text = svgEl('text', { class: 'node-hash', 'text-anchor': 'middle', dy: '0.36em', text: n.hash });
    inner.append(glow, headRing, ring, core, text);
    g.appendChild(inner);
    g.setAttribute('transform', 'translate(' + n.x.toFixed(2) + ' ' + n.y.toFixed(2) + ')');
    g.addEventListener('pointerenter', function () { showTooltip(n.hash); });
    g.addEventListener('pointerleave', function () { hideTooltip(); });
    g.addEventListener('click', function () {
      if (suppressClick) return;
      insertHashToInput(n.hash);
    });
    dom.nodeLayer.appendChild(g);
    return {
      el: g, inner: inner, hash: n.hash,
      curX: n.x, curY: n.y, startX: n.x, startY: n.y, tx: n.x, ty: n.y, moving: false
    };
  }

  /* ------------------------------ 连线 DOM ------------------------------ */

  function createEdgeEntry(edge, delay) {
    const g = svgEl('g', { class: 'edge-group is-new', 'data-key': edge.key });
    g.style.setProperty('--c', edge.color);
    g.style.setProperty('--delay', delay + 'ms');
    const halo = svgEl('path', { class: 'edge-halo' });
    const line = svgEl('path', { class: 'edge-line' });
    g.append(halo, line);
    dom.edgeLayer.appendChild(g);
    return { el: g, halo: halo, line: line, from: edge.from, to: edge.to, color: edge.color, dangling: false };
  }

  function edgePathFromEntries(entry) {
    const a = nodeEls.get(entry.from);
    const b = nodeEls.get(entry.to);
    if (!a || !b) return '';
    return GG.edgePath(a.curX, a.curY, b.curX, b.curY);
  }

  function refreshEdge(entry) {
    const d = edgePathFromEntries(entry);
    if (!d) return;
    entry.halo.setAttribute('d', d);
    entry.line.setAttribute('d', d);
  }

  function animateEdgeDraw(entry, delay) {
    const line = entry.line;
    const g = entry.el;
    let len = 0;
    try { len = Math.max(1, line.getTotalLength()); } catch (e) { len = 1; }
    line.style.transition = 'none';
    line.style.strokeDasharray = len + ' ' + len;
    line.style.strokeDashoffset = String(len);
    setTimeout(function () {
      if (!line.isConnected) return;
      line.style.transition = 'stroke-dashoffset 0.62s cubic-bezier(0.3, 0.75, 0.3, 1)';
      line.style.strokeDashoffset = '0';
    }, delay + 20);
    setTimeout(function () {
      if (!line.isConnected) return;
      line.style.transition = '';
      line.style.strokeDasharray = '';
      line.style.strokeDashoffset = '';
      g.classList.remove('is-new');
    }, delay + 760);
  }

  /* ------------------------------ 引用徽章 DOM ------------------------------ */

  function createRefEntry(r, delay) {
    const g = svgEl('g', { class: 'ref ref-' + r.type + ' is-new', 'data-key': r.key });
    g.style.setProperty('--delay', delay + 'ms');
    g.style.setProperty('--c', r.color);
    g.style.setProperty('--fill', mixHex(r.color, '#0c1426', 0.26));
    const inner = svgEl('g', { class: 'ref-inner' });
    const h = r.h;
    const yTop = -h / 2;
    const rx = Math.min(10, h / 2);
    if (r.type === 'branch') {
      inner.appendChild(svgEl('rect', { class: 'ref-branch-rect', x: 0, y: yTop, width: r.w, height: h, rx: rx }));
      inner.appendChild(svgEl('text', {
        class: 'ref-branch-text', x: 12, y: 0, dy: '0.36em',
        style: 'font-size:' + (12.5) + 'px', text: r.name
      }));
    } else if (r.type === 'head') {
      inner.appendChild(svgEl('rect', { class: 'ref-head-rect', x: 0, y: yTop, width: r.w, height: h, rx: rx }));
      inner.appendChild(svgEl('text', {
        class: 'ref-head-text', x: 10, y: 0, dy: '0.36em',
        style: 'font-size:11px', text: 'HEAD*'
      }));
      inner.appendChild(svgEl('path', {
        class: 'ref-head-arrow',
        d: 'M ' + (r.w - 17) + ' 0 L ' + (r.w - 9.5) + ' -4.2 L ' + (r.w - 9.5) + ' 4.2 Z'
      }));
    } else {
      inner.appendChild(svgEl('rect', { class: 'ref-tag-rect', x: 0, y: yTop, width: r.w, height: h, rx: rx }));
      inner.appendChild(svgEl('path', {
        class: 'ref-tag-diamond',
        d: 'M 12 0 L 16 -4 L 20 0 L 16 4 Z'
      }));
      inner.appendChild(svgEl('text', {
        class: 'ref-tag-text', x: 24, y: 0, dy: '0.36em',
        style: 'font-size:12px', text: r.name
      }));
    }
    g.appendChild(inner);
    g.setAttribute('transform', 'translate(' + r.x.toFixed(2) + ' ' + r.y.toFixed(2) + ')');
    dom.refLayer.appendChild(g);
    return {
      el: g, inner: inner, key: r.key, type: r.type, name: r.name, hash: r.hash,
      color: r.color, curX: r.x, curY: r.y, startX: r.x, startY: r.y, tx: r.x, ty: r.y, moving: false
    };
  }

  /* ------------------------------ 主渲染函数 ------------------------------ */

  function renderGraph(opts) {
    opts = opts || {};
    cancelLayoutTween();
    hideTooltip();
    const layout = GG.computeLayout(engine.repo, MAIN_LAYOUT_OPTS);
    const prevCount = nodeEls.size;
    const baseDelay = opts.baseDelay != null ? opts.baseDelay : (prevCount === 0 ? 42 : 92);
    const newDelayByHash = {};
    let newIndex = 0;

    // 1. 移除已经不存在的节点 / 引用 / 连线
    const layoutNodeSet = new Set(layout.nodes.map(function (n) { return n.hash; }));
    for (const hash of Array.from(nodeEls.keys())) {
      if (!layoutNodeSet.has(hash)) {
        const entry = nodeEls.get(hash);
        entry.el.remove();
        nodeEls.delete(hash);
      }
    }
    const layoutRefSet = new Set(layout.refs.map(function (r) { return r.key; }));
    for (const key of Array.from(refEls.keys())) {
      if (!layoutRefSet.has(key)) {
        const entry = refEls.get(key);
        entry.el.remove();
        refEls.delete(key);
      }
    }
    const layoutEdgeSet = new Set(layout.edges.map(function (e) { return e.key; }));
    for (const key of Array.from(edgeEls.keys())) {
      if (!layoutEdgeSet.has(key)) {
        const entry = edgeEls.get(key);
        entry.el.remove();
        edgeEls.delete(key);
      }
    }

    // 2. 节点
    const nodeDanglingMap = {};
    for (const n of layout.nodes) {
      nodeDanglingMap[n.hash] = !!n.dangling;
      const existing = nodeEls.get(n.hash);
      if (existing) {
        existing.startX = existing.curX;
        existing.startY = existing.curY;
        existing.tx = n.x;
        existing.ty = n.y;
        existing.moving = Math.abs(existing.tx - existing.startX) > 0.05 || Math.abs(existing.ty - existing.startY) > 0.05;
        existing.el.classList.toggle('is-dangling', !!n.dangling);
        existing.el.classList.toggle('is-head', !!n.isHead);
        existing.el.style.setProperty('--c', n.color);
      } else {
        const delay = newIndex * baseDelay;
        const entry = createNodeEntry(n, delay);
        entry.el.classList.toggle('is-head', !!n.isHead);
        entry.el.classList.toggle('is-dangling', !!n.dangling);
        nodeEls.set(n.hash, entry);
        newDelayByHash[n.hash] = delay;
        newIndex++;
      }
    }

    // 3. 连线
    const newEdgeEntries = [];
    for (const edge of layout.edges) {
      const existing = edgeEls.get(edge.key);
      const dangling = !!nodeDanglingMap[edge.to];
      if (existing) {
        if (existing.color !== edge.color) {
          existing.color = edge.color;
          existing.el.style.setProperty('--c', edge.color);
        }
        existing.dangling = dangling;
        existing.el.classList.toggle('is-dangling', dangling);
      } else {
        const delay = newDelayByHash[edge.to] != null ? newDelayByHash[edge.to] : 60;
        const entry = createEdgeEntry(edge, delay);
        entry.dangling = dangling;
        entry.el.classList.toggle('is-dangling', dangling);
        edgeEls.set(edge.key, entry);
        newEdgeEntries.push({ entry: entry, delay: delay });
      }
    }

    // 4. 引用徽章
    for (const r of layout.refs) {
      const existing = refEls.get(r.key);
      if (existing) {
        existing.startX = existing.curX;
        existing.startY = existing.curY;
        existing.tx = r.x;
        existing.ty = r.y;
        existing.moving = Math.abs(existing.tx - existing.startX) > 0.05 || Math.abs(existing.ty - existing.startY) > 0.05;
        if (existing.color !== r.color) {
          existing.color = r.color;
          existing.el.style.setProperty('--c', r.color);
          existing.el.style.setProperty('--fill', mixHex(r.color, '#0c1426', 0.26));
        }
      } else {
        const delay = newDelayByHash[r.hash] != null ? newDelayByHash[r.hash] + 70 : 70;
        const entry = createRefEntry(r, delay);
        refEls.set(r.key, entry);
      }
    }

    // 5. 初始连线路径（使用当前/初始位置）
    for (const entry of edgeEls.values()) refreshEdge(entry);

    // 6. 位置补间动画
    const moving = [];
    for (const entry of nodeEls.values()) if (entry.moving) moving.push(entry);
    for (const entry of refEls.values()) if (entry.moving) moving.push(entry);

    if (moving.length) {
      const t0 = performance.now();
      const dur = 520;
      const step = function (now) {
        const t = Math.min(1, (now - t0) / dur);
        const e = easeInOutCubic(t);
        for (const m of moving) {
          m.curX = lerp(m.startX, m.tx, e);
          m.curY = lerp(m.startY, m.ty, e);
          m.el.setAttribute('transform', 'translate(' + m.curX.toFixed(2) + ' ' + m.curY.toFixed(2) + ')');
        }
        for (const edge of edgeEls.values()) refreshEdge(edge);
        if (t < 1) {
          layoutAnim = requestAnimationFrame(step);
        } else {
          layoutAnim = null;
          for (const m of moving) {
            m.curX = m.tx; m.curY = m.ty; m.moving = false;
            m.el.setAttribute('transform', 'translate(' + m.curX.toFixed(2) + ' ' + m.curY.toFixed(2) + ')');
          }
          for (const edge of edgeEls.values()) refreshEdge(edge);
        }
      };
      layoutAnim = requestAnimationFrame(step);
    }

    // 7. 新连线描边生长动画
    for (const item of newEdgeEntries) animateEdgeDraw(item.entry, item.delay);

    currentLayout = layout;

    // 8. 自动适应视图
    if (autoFit) {
      if (opts.initial || prevCount === 0) fitView(false, layout);
      else fitView(true, layout);
    }
  }

  /* ------------------------------ HUD 与提示符 ------------------------------ */

  function updateHud() {
    dom.canvasHud.replaceChildren();
    const modeChip = el('span', { class: 'hud-chip mode-chip' },
      currentMode === 'sandbox' ? '∞ 自由沙盒' : '第 ' + currentLevel.id + ' 关 · ' + currentLevel.title);
    const info = GG.getHeadInfo(engine.repo);
    const headChip = el('span', { class: 'hud-chip head-chip' + (info.attached ? '' : ' detached') });
    headChip.appendChild(el('i', { class: 'hc-dot' }));
    if (info.attached) {
      headChip.append(document.createTextNode('HEAD ➤ ' + info.branch + ' @ '), el('code', { text: info.hash || '-------' }));
    } else {
      headChip.append(document.createTextNode('HEAD 游离 @ '), el('code', { text: info.hash || '-------' }));
    }
    const total = Object.keys(engine.repo.commits).length;
    const reach = GG.getReachable(engine.repo).size;
    const dangling = total - reach;
    const stats = el('span', { class: 'hud-chip' },
      total + ' 个提交 · ' + Object.keys(engine.repo.branches).length + ' 个分支' + (dangling ? ' · ' + dangling + ' 个悬空' : ''));
    dom.canvasHud.append(modeChip, headChip, stats);
  }

  function updatePrompt() {
    const info = GG.getHeadInfo(engine.repo);
    if (info.attached) {
      dom.inputPrompt.textContent = info.branch + ' ❯';
      dom.inputPrompt.classList.remove('detached');
      dom.termBranch.textContent = info.branch + ' @ ' + (info.hash || '-------');
    } else {
      dom.inputPrompt.textContent = 'HEAD@' + (info.hash || '-------') + ' ❯';
      dom.inputPrompt.classList.add('detached');
      dom.termBranch.textContent = 'detached HEAD @ ' + (info.hash || '-------');
    }
  }

  /* ================================ 悬停详情卡 ================================ */

  function showTooltip(hash) {
    if (panState && panState.moved) return;
    const c = engine.repo.commits[hash];
    if (!c) return;
    const entry = nodeEls.get(hash);
    if (!entry) return;
    const nodeLayout = currentLayout ? currentLayout.nodes.find(function (n) { return n.hash === hash; }) : null;
    const lane = currentLayout ? currentLayout.laneOf[hash] : 0;
    const color = GG.laneColor(lane == null ? 0 : lane);
    const dangling = nodeLayout ? nodeLayout.dangling : !GG.getReachable(engine.repo).has(hash);

    tooltipHash = hash;
    dom.tooltip.style.setProperty('--c', color);
    dom.tooltip.replaceChildren();

    const head = el('div', { class: 'tt-head' });
    head.append(el('span', { class: 'tt-dot' }), el('span', { class: 'tt-hash', text: c.hash }));
    if (dangling) head.append(el('span', { class: 'tt-badge dangling', text: '悬空历史' }));
    else if (c.parents.length === 2) head.append(el('span', { class: 'tt-badge merge', text: '合并提交' }));
    else head.append(el('span', { class: 'tt-badge', text: '活跃提交' }));

    const msg = el('div', { class: 'tt-msg', text: c.message });

    const parentRow = el('div', { class: 'tt-row' });
    parentRow.append(el('span', { class: 'k', text: '父提交' }),
      el('span', { class: 'v', text: c.parents.length ? c.parents.join('  ·  ') : '（根提交）' }));

    const timeRow = el('div', { class: 'tt-row' });
    timeRow.append(el('span', { class: 'k', text: '时间' }), el('span', { class: 'v', text: GG.formatDateTime(c.timestamp) }));

    const refNames = [];
    for (const name of Object.keys(engine.repo.branches)) {
      if (engine.repo.branches[name] === hash) {
        refNames.push(engine.repo.head.type === 'branch' && engine.repo.head.name === name ? 'HEAD ➤ ' + name : name);
      }
    }
    if (engine.repo.head.type === 'detached' && engine.repo.head.hash === hash) refNames.push('HEAD（游离）');
    for (const name of Object.keys(engine.repo.tags)) {
      if (engine.repo.tags[name] === hash) refNames.push('tag: ' + name);
    }
    const refRow = el('div', { class: 'tt-row' });
    refRow.append(el('span', { class: 'k', text: '引用' }), el('span', { class: 'v', text: refNames.length ? refNames.join('  ·  ') : '—' }));

    let sourceRow = null;
    if (c.sourceHash) {
      sourceRow = el('div', { class: 'tt-row' });
      sourceRow.append(el('span', { class: 'k', text: c.revertOf ? '抵消' : '来源' }),
        el('span', { class: 'v', text: (c.revertOf ? '撤销提交 ' : '复制/重放自 ') + c.sourceHash }));
    }

    const tipRow = el('div', { class: 'tt-tip' });
    tipRow.append(el('span', { text: '点击节点 → 把短哈希填入终端' }), el('span', { text: '#' + (c.seq + 1) }));

    dom.tooltip.append(head, msg, parentRow, timeRow, refRow);
    if (sourceRow) dom.tooltip.appendChild(sourceRow);
    dom.tooltip.appendChild(tipRow);
    dom.tooltip.hidden = false;

    // 定位（相对 canvas-panel）
    const panelW = dom.canvasPanel.clientWidth;
    const panelH = dom.canvasPanel.clientHeight;
    const tipW = dom.tooltip.offsetWidth;
    const tipH = dom.tooltip.offsetHeight;
    const sx = view.tx + entry.curX * view.k;
    const sy = view.ty + entry.curY * view.k;
    let left = sx + 24 * view.k + 14;
    if (left + tipW > panelW - 10) left = sx - 24 * view.k - tipW - 14;
    left = clamp(left, 10, Math.max(10, panelW - tipW - 10));
    let top = sy - tipH * 0.35;
    top = clamp(top, 10, Math.max(10, panelH - tipH - 10));
    dom.tooltip.style.left = left.toFixed(1) + 'px';
    dom.tooltip.style.top = top.toFixed(1) + 'px';
  }

  function hideTooltip() {
    tooltipHash = null;
    dom.tooltip.hidden = true;
  }

  function insertHashToInput(hash) {
    const cur = dom.cmdInput.value;
    const needsSpace = cur.length > 0 && !/\s$/.test(cur);
    dom.cmdInput.value = cur + (needsSpace ? ' ' : '') + hash + ' ';
    dom.cmdInput.focus({ preventScroll: true });
    dom.cmdInput.classList.remove('flash');
    void dom.cmdInput.offsetWidth;
    dom.cmdInput.classList.add('flash');
    showToast('已把短哈希 ' + hash + ' 填入终端');
  }

  let toastTimer = null;
  function showToast(text) {
    dom.toast.textContent = text;
    dom.toast.hidden = false;
    dom.toast.style.animation = 'none';
    void dom.toast.offsetWidth;
    dom.toast.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { dom.toast.hidden = true; }, 1800);
  }

  /* ================================ 缩放与平移 ================================ */

  let panState = null;

  function onPanMove(e) {
    if (!panState || e.pointerId !== panState.pointerId) return;
    const dx = e.clientX - panState.sx;
    const dy = e.clientY - panState.sy;
    if (!panState.moved && Math.hypot(dx, dy) > 4) {
      panState.moved = true;
      suppressClick = true;
      dom.svgWrap.classList.add('dragging');
      cancelViewTween();
      hideTooltip();
    }
    if (panState.moved) {
      autoFit = false;
      view.tx = panState.tx + dx;
      view.ty = panState.ty + dy;
      applyView();
    }
  }

  function onPanEnd(e) {
    if (!panState) return;
    if (e && e.pointerId != null && e.pointerId !== panState.pointerId) return;
    const moved = panState.moved;
    panState = null;
    dom.svgWrap.classList.remove('dragging');
    window.removeEventListener('pointermove', onPanMove);
    window.removeEventListener('pointerup', onPanEnd);
    window.removeEventListener('pointercancel', onPanEnd);
    if (moved) setTimeout(function () { suppressClick = false; }, 60);
    else suppressClick = false;
  }

  function zoomAt(mx, my, newK) {
    newK = clamp(newK, 0.3, 2.6);
    const ratio = newK / view.k;
    view.tx = mx - (mx - view.tx) * ratio;
    view.ty = my - (my - view.ty) * ratio;
    view.k = newK;
    applyView();
  }

  function zoomAtCenter(factor) {
    cancelViewTween();
    autoFit = false;
    const w = dom.svgWrap.clientWidth, h = dom.svgWrap.clientHeight;
    zoomAt(w / 2, h / 2, view.k * factor);
  }

  function bindCanvasInteractions() {
    dom.svgWrap.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      relaxAutoFitSoon();
      panState = { pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, tx: view.tx, ty: view.ty, moved: false };
      window.addEventListener('pointermove', onPanMove);
      window.addEventListener('pointerup', onPanEnd);
      window.addEventListener('pointercancel', onPanEnd);
    });

    dom.svgWrap.addEventListener('wheel', function (e) {
      e.preventDefault();
      cancelViewTween();
      autoFit = false;
      const rect = dom.svgWrap.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const delta = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaY;
      const factor = Math.exp(-delta * 0.00125);
      zoomAt(mx, my, view.k * factor);
    }, { passive: false });

    dom.zoomIn.addEventListener('click', function () { zoomAtCenter(1.2); });
    dom.zoomOut.addEventListener('click', function () { zoomAtCenter(1 / 1.2); });
    dom.zoomLabel.addEventListener('click', function () {
      cancelViewTween();
      autoFit = false;
      const w = dom.svgWrap.clientWidth, h = dom.svgWrap.clientHeight;
      zoomAt(w / 2, h / 2, 1);
    });
    dom.zoomFit.addEventListener('click', function () {
      autoFit = true;
      fitView(true);
    });
  }

  function relaxAutoFitSoon() { /* 预留：拖动超过阈值时才关闭自动适应 */ }

  /* ================================ 快捷操作栏 ================================ */

  let popoverActionId = null;

  function closeQuickPopover() {
    if (!dom.quickPopover) return;
    dom.quickPopover.hidden = true;
    dom.quickPopover.replaceChildren();
    popoverActionId = null;
  }

  function refOptions(includeHead) {
    const repo = engine.repo;
    const opts = [];
    if (includeHead) opts.push({ value: 'HEAD', label: 'HEAD（当前位置 ' + (GG.getHeadHash(repo) || '-------') + '）' });
    for (const name of Object.keys(repo.branches)) {
      const h = repo.branches[name];
      const c = repo.commits[h];
      opts.push({ value: name, label: '分支  ' + name + '  →  ' + h + '  ' + (c ? c.message : '') });
    }
    for (const name of Object.keys(repo.tags)) {
      const h = repo.tags[name];
      opts.push({ value: name, label: '标签  ' + name + '  →  ' + h });
    }
    const reach = GG.getReachable(repo);
    const commits = Object.values(repo.commits).filter(function (c) { return reach.has(c.hash); }).sort(function (a, b) { return b.seq - a.seq; });
    for (const c of commits) {
      opts.push({ value: c.hash, label: '提交  ' + c.hash + '  ' + c.message });
    }
    return dedupeOptions(opts);
  }

  function branchOnlyOptions(excludeName) {
    const repo = engine.repo;
    const opts = [];
    for (const name of Object.keys(repo.branches)) {
      if (excludeName && name === excludeName) continue;
      const h = repo.branches[name];
      const c = repo.commits[h];
      opts.push({ value: name, label: name + '  →  ' + h + '  ' + (c ? c.message : '') });
    }
    return opts;
  }

  function commitOnlyOptions() {
    const repo = engine.repo;
    const reach = GG.getReachable(repo);
    return Object.values(repo.commits)
      .filter(function (c) { return reach.has(c.hash); })
      .sort(function (a, b) { return b.seq - a.seq; })
      .map(function (c) {
        const refs = [];
        for (const b of Object.keys(repo.branches)) if (repo.branches[b] === c.hash) refs.push(b);
        for (const t of Object.keys(repo.tags)) if (repo.tags[t] === c.hash) refs.push(t);
        return { value: c.hash, label: c.hash + '  ' + c.message + (refs.length ? '  [' + refs.join(', ') + ']' : '') };
      });
  }

  function dedupeOptions(opts) {
    const seen = new Set();
    const out = [];
    for (const o of opts) {
      if (seen.has(o.value)) continue;
      seen.add(o.value);
      out.push(o);
    }
    return out;
  }

  function openPopover(cfg) {
    closeQuickPopover();
    popoverActionId = cfg.id || 'pop';

    const head = el('div', { class: 'qp-head' });
    head.append(el('span', { class: 'qp-title', text: cfg.title }));
    const closeBtn = el('button', { type: 'button', class: 'qp-close', title: '关闭 (Esc)', text: '×' });
    closeBtn.addEventListener('click', closeQuickPopover);
    head.appendChild(closeBtn);

    const form = el('form', { class: 'qp-form', novalidate: true });
    if (cfg.desc) form.appendChild(el('div', { class: 'qp-desc', text: cfg.desc }));

    const controls = {};
    for (const f of cfg.fields || []) {
      if (f.type === 'checkbox') {
        const wrap = el('label', { class: 'qp-check' });
        const input = el('input', { type: 'checkbox' });
        input.checked = !!f.value;
        wrap.append(input, document.createTextNode(f.label));
        form.appendChild(wrap);
        controls[f.name] = { type: 'checkbox', el: input };
      } else {
        const wrap = el('div', { class: 'qp-field' });
        wrap.appendChild(el('label', { text: f.label }));
        let control;
        if (f.type === 'select') {
          control = el('select');
          for (const o of f.options || []) {
            control.appendChild(el('option', { value: o.value, text: o.label }));
          }
          if (f.value != null && (f.options || []).some(function (o) { return String(o.value) === String(f.value); })) {
            control.value = f.value;
          }
        } else {
          control = el('input', { type: 'text', placeholder: f.placeholder || '', spellcheck: 'false', autocomplete: 'off' });
          control.value = f.value != null ? f.value : '';
        }
        wrap.appendChild(control);
        form.appendChild(wrap);
        controls[f.name] = { type: f.type || 'text', el: control };
      }
    }

    const errorBox = el('div', { class: 'qp-error' });
    form.appendChild(errorBox);

    const actions = el('div', { class: 'qp-actions' });
    const cancel = el('button', { type: 'button', class: 'btn ghost small', text: '取消' });
    cancel.addEventListener('click', closeQuickPopover);
    const submit = el('button', { type: 'submit', class: 'btn primary small', text: cfg.submitLabel || '执行' });
    actions.append(cancel, submit);
    form.appendChild(actions);

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      const values = {};
      for (const name of Object.keys(controls)) {
        const c = controls[name];
        values[name] = c.type === 'checkbox' ? c.el.checked : c.el.value.trim();
      }
      let res;
      try {
        res = cfg.onSubmit(values);
      } catch (err) {
        res = { error: err && err.message ? err.message : String(err) };
      }
      if (res && typeof res === 'object') {
        errorBox.textContent = res.error || '参数不正确';
        const first = form.querySelector('input[type="text"], select');
        if (first) { try { first.focus(); } catch (e2) { /* ignore */ } }
        return;
      }
      if (typeof res === 'string') {
        closeQuickPopover();
        executeCommand(res);
      }
    });

    dom.quickPopover.replaceChildren(head, form);
    dom.quickPopover.hidden = false;

    // 聚焦第一个可编辑控件
    requestAnimationFrame(function () {
      const first = dom.quickPopover.querySelector('input[type="text"], select, input[type="checkbox"]');
      if (first) { try { first.focus(); if (first.select && first.type === 'text') first.select(); } catch (e3) { /* ignore */ } }
    });
  }

  const QUICK_ACTIONS = [
    {
      id: 'commit', ico: '●', label: '提交', cls: 'qb-commit',
      title: '一键提交：自动生成提交信息（自定义信息请直接在终端输入 git commit -m "..."）',
      run: function () {
        const n = Object.keys(engine.repo.commits).length + 1;
        executeCommand('git commit -m "chore: 提交更新 #' + n + '"');
      }
    },
    {
      id: 'undo', ico: '↶', label: '撤销', cls: 'qb-undo',
      title: '命令级撤销上一步（undo），可连续撤销',
      run: function () { executeCommand('undo'); }
    },
    {
      id: 'branch', ico: '⑂', label: '新建分支',
      title: '新建分支（可选择起点、创建后立即切换）',
      open: function () {
        openPopover({
          id: 'branch',
          title: '新建分支',
          desc: '在当前提交（或指定起点）上创建一个新的分支指针。',
          submitLabel: '创建分支',
          fields: [
            { name: 'name', type: 'text', label: '分支名称', placeholder: '例如 feature/pay', value: '' },
            { name: 'start', type: 'select', label: '起点', options: refOptions(true), value: 'HEAD' },
            { name: 'switch', type: 'checkbox', label: '创建后立即切换过去（git checkout -b）', value: true }
          ],
          onSubmit: function (v) {
            if (!v.name) return { error: '请输入分支名称' };
            const nameErr = GG.validateRefName(v.name, 'branch');
            if (nameErr) return { error: '分支名不合法：' + nameErr };
            if (engine.repo.branches[v.name]) return { error: '分支 "' + v.name + '" 已存在' };
            const startPart = v.start && v.start !== 'HEAD' ? ' ' + v.start : '';
            if (v.switch) return 'git checkout -b ' + v.name + startPart;
            return 'git branch ' + v.name + startPart;
          }
        });
      }
    },
    {
      id: 'switch', ico: '⇄', label: '切换',
      title: '切换分支，或游离到某个提交/标签',
      open: function () {
        const opts = refOptions(false);
        if (!opts.length) { showToast('没有可切换的目标'); return; }
        openPopover({
          id: 'switch',
          title: '切换分支 / 游离 HEAD',
          desc: '选择本地分支会附着到该分支；选择标签或提交则进入游离 HEAD 状态。',
          submitLabel: '切换',
          fields: [{ name: 'target', type: 'select', label: '目标引用', options: opts, value: opts[0].value }],
          onSubmit: function (v) { return 'git checkout ' + v.target; }
        });
      }
    },
    {
      id: 'merge', ico: '⤵', label: '合并',
      title: '把其他分支合并进当前分支（自动区分快进 / 三方合并）',
      open: function () {
        const cur = engine.repo.head.type === 'branch' ? engine.repo.head.name : null;
        const opts = branchOnlyOptions(cur);
        if (!opts.length) { showToast('没有其他分支可以合并'); return; }
        openPopover({
          id: 'merge',
          title: '合并分支',
          desc: '把选中的分支合并进当前分支：能快进则快进，分叉则创建双父合并提交。',
          submitLabel: '执行合并',
          fields: [
            { name: 'target', type: 'select', label: '要合并进来的分支', options: opts, value: opts[0].value },
            { name: 'noff', type: 'checkbox', label: '强制创建合并提交（--no-ff）', value: false }
          ],
          onSubmit: function (v) { return 'git merge ' + (v.noff ? '--no-ff ' : '') + v.target; }
        });
      }
    },
    {
      id: 'rebase', ico: '⤴', label: 'Rebase',
      title: '把当前分支的独有提交重放到目标之上',
      open: function () {
        const opts = refOptions(false);
        if (!opts.length) { showToast('没有可用的变基目标'); return; }
        openPopover({
          id: 'rebase',
          title: 'Rebase 变基',
          desc: '将当前分支的独有提交按顺序复制重放到目标提交之上，旧提交会灰显为悬空历史。',
          submitLabel: '执行 Rebase',
          fields: [{ name: 'target', type: 'select', label: '变基目标', options: opts, value: opts[0].value }],
          onSubmit: function (v) { return 'git rebase ' + v.target; }
        });
      }
    },
    {
      id: 'cherry', ico: '✂', label: 'Cherry-pick',
      title: '复制摘取指定提交到当前 HEAD 之上',
      open: function () {
        const opts = commitOnlyOptions();
        if (!opts.length) { showToast('没有可摘取的提交'); return; }
        openPopover({
          id: 'cherry',
          title: 'Cherry-pick 摘取提交',
          desc: '选择任意一个提交，把它的改动复制一份到当前 HEAD 之上，原分支不受影响。',
          submitLabel: '执行 Cherry-pick',
          fields: [{ name: 'target', type: 'select', label: '要摘取的提交', options: opts, value: opts[0].value }],
          onSubmit: function (v) { return 'git cherry-pick ' + v.target; }
        });
      }
    },
    {
      id: 'reset', ico: '⏮', label: 'Reset',
      title: 'git reset --hard：直接把当前分支/HEAD 指针移到目标提交',
      open: function () {
        const opts = commitOnlyOptions();
        if (!opts.length) { showToast('没有可重置的目标'); return; }
        openPopover({
          id: 'reset',
          title: 'Reset --hard 回退指针',
          desc: '直接把当前分支（或游离 HEAD）指针移到目标提交；被丢弃的提交若无引用会灰显悬空。',
          submitLabel: '执行 Reset --hard',
          fields: [{ name: 'target', type: 'select', label: '重置到', options: opts, value: opts[0].value }],
          onSubmit: function (v) { return 'git reset --hard ' + v.target; }
        });
      }
    },
    {
      id: 'revert', ico: '↩', label: 'Revert',
      title: 'git revert：追加一个反向提交来抵消目标提交（不改写历史）',
      open: function () {
        const opts = commitOnlyOptions();
        if (!opts.length) { showToast('没有可撤销的提交'); return; }
        openPopover({
          id: 'revert',
          title: 'Revert 追加反向提交',
          desc: '不移动指针、不改写历史，只在当前 HEAD 之后追加一个“反向操作”的新提交。',
          submitLabel: '执行 Revert',
          fields: [{ name: 'target', type: 'select', label: '要撤销的提交', options: opts, value: opts[0].value }],
          onSubmit: function (v) { return 'git revert ' + v.target; }
        });
      }
    },
    {
      id: 'tag', ico: '⚑', label: '打标签',
      title: '在指定提交上创建轻量标签',
      open: function () {
        openPopover({
          id: 'tag',
          title: '创建标签',
          desc: '在当前 HEAD（或指定引用）上创建一个轻量标签，例如 v1.0.0。',
          submitLabel: '创建标签',
          fields: [
            { name: 'name', type: 'text', label: '标签名称', placeholder: '例如 v1.0.0', value: '' },
            { name: 'target', type: 'select', label: '目标提交', options: refOptions(true), value: 'HEAD' }
          ],
          onSubmit: function (v) {
            if (!v.name) return { error: '请输入标签名称' };
            const nameErr = GG.validateRefName(v.name, 'tag');
            if (nameErr) return { error: '标签名不合法：' + nameErr };
            if (engine.repo.tags[v.name]) return { error: '标签 "' + v.name + '" 已存在' };
            return 'git tag ' + v.name + (v.target && v.target !== 'HEAD' ? ' ' + v.target : '');
          }
        });
      }
    },
    {
      id: 'delbranch', ico: '✕', label: '删分支', cls: 'qb-danger',
      title: '删除本地分支（-d 安全检查，未合并可用 -D 强制删除）',
      open: function () {
        const cur = engine.repo.head.type === 'branch' ? engine.repo.head.name : null;
        const opts = branchOnlyOptions(cur);
        if (!opts.length) { showToast('没有可删除的其他分支'); return; }
        openPopover({
          id: 'delbranch',
          title: '删除分支',
          desc: '-d 只能删除已经合并进当前 HEAD 的分支；未合并的分支需要勾选 -D 强制删除。',
          submitLabel: '删除分支',
          fields: [
            { name: 'target', type: 'select', label: '要删除的分支', options: opts, value: opts[0].value },
            { name: 'force', type: 'checkbox', label: '强制删除未合并分支（-D，会丢弃分支上的提交）', value: false }
          ],
          onSubmit: function (v) { return 'git branch ' + (v.force ? '-D ' : '-d ') + v.target; }
        });
      }
    }
  ];

  function buildQuickBar() {
    dom.quickBar.replaceChildren();
    for (const act of QUICK_ACTIONS) {
      const btn = el('button', {
        type: 'button', class: 'quick-btn ' + (act.cls || ''), title: act.title || act.label,
        'data-action': act.id
      });
      btn.append(el('span', { class: 'qb-ico', text: act.ico }), document.createTextNode(act.label));
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (popoverActionId === act.id && !dom.quickPopover.hidden) { closeQuickPopover(); return; }
        if (act.run) {
          closeQuickPopover();
          act.run();
          dom.cmdInput.focus({ preventScroll: true });
        } else if (act.open) {
          act.open();
        }
      });
      dom.quickBar.appendChild(btn);
    }
  }

  /* ================================ Tab 补全 ================================ */

  const GIT_SUBS = ['commit', 'branch', 'checkout', 'switch', 'merge', 'rebase', 'cherry-pick', 'reset', 'revert', 'tag', 'status', 'log', 'help'];

  function longestCommonPrefix(arr) {
    if (!arr.length) return '';
    let prefix = arr[0];
    for (let i = 1; i < arr.length; i++) {
      while (!arr[i].startsWith(prefix)) {
        prefix = prefix.slice(0, -1);
        if (!prefix) return '';
      }
    }
    return prefix;
  }

  function completionPools() {
    const repo = engine.repo;
    const reach = GG.getReachable(repo);
    const hashes = Object.values(repo.commits)
      .filter(function (c) { return reach.has(c.hash); })
      .sort(function (a, b) { return b.seq - a.seq; })
      .map(function (c) { return c.hash; });
    return {
      branches: Object.keys(repo.branches),
      tags: Object.keys(repo.tags),
      hashes: hashes,
      refs: dedupeStrings(['HEAD'].concat(Object.keys(repo.branches), Object.keys(repo.tags), hashes))
    };
  }

  function dedupeStrings(arr) {
    return Array.from(new Set(arr));
  }

  function completeInput(value) {
    const v = String(value == null ? '' : value);
    const trimmed = v.trim();
    const endsSpace = /\s$/.test(v);

    if (!trimmed) {
      return applyTokenCompletion('', '', ['git', 'help', 'undo', 'clear'], true, v);
    }
    if (!v.startsWith('git')) {
      if (trimmed.indexOf(' ') !== -1) return { value: v, candidates: [], changed: false };
      const first = trimmed;
      if (first === 'git') return { value: v + ' ', candidates: ['git'], changed: true };
      const base = v.slice(0, v.length - first.length);
      return applyTokenCompletion(base, first, ['git', 'help', 'undo', 'clear'].filter(function (c) { return c.startsWith(first); }), true, v);
    }

    const parts = trimmed.split(/\s+/);
    if (parts.length === 1) {
      if (endsSpace) {
        // "git " 后按 Tab：列出全部子命令
        return applyTokenCompletion(v, '', GIT_SUBS, true, v);
      }
      // 输入正好是 "git"（不含末尾空格）
      return { value: v + ' ', candidates: ['git'], changed: true };
    }

    if (parts.length === 2 && !endsSpace) {
      // 正在补全子命令（可能还带着 "git " 前缀）
      const prefix = parts[1];
      const cands = GIT_SUBS.filter(function (s) { return s.startsWith(prefix); });
      const base = v.slice(0, v.length - prefix.length);
      return applyTokenCompletion(base, prefix, cands, true, v);
    }

    let sub = parts[1];
    if (GIT_SUBS.indexOf(sub) === -1) {
      // "git che " 这种：补全子命令
      const prefix = sub;
      const cands = GIT_SUBS.filter(function (s) { return s.startsWith(prefix); });
      const base = v.slice(0, v.length - prefix.length - (endsSpace ? 1 : 0));
      return applyTokenCompletion(base, prefix, cands, true, v);
    }

    // 参数补全
    const prefix = endsSpace ? '' : parts[parts.length - 1];
    const baseText = endsSpace ? v : v.slice(0, v.length - prefix.length);
    const fullTokens = endsSpace ? parts.slice() : parts.slice(0, -1);
    const argIndex = fullTokens.length - 2; // 子命令后的第几个参数（0 开始）

    const pools = completionPools();
    let flags = [];
    let pool = [];

    if (sub === 'commit') {
      flags = ['-m'];
      pool = [];
    } else if (sub === 'branch') {
      if (argIndex === 0) {
        flags = ['-d', '-D', '-f'];
        pool = pools.branches;
      } else if (fullTokens[2] === '-d' || fullTokens[2] === '-D') {
        pool = pools.branches;
      } else if (fullTokens[2] === '-f') {
        pool = argIndex === 1 ? pools.branches : pools.refs;
      } else {
        pool = pools.refs;
      }
    } else if (sub === 'checkout') {
      if (argIndex === 0) {
        flags = ['-b'];
        pool = pools.refs;
      } else if (fullTokens[2] === '-b') {
        pool = argIndex === 1 ? [] : pools.refs;
      } else {
        pool = [];
      }
    } else if (sub === 'switch') {
      if (argIndex === 0) {
        flags = ['-c', '--detach'];
        pool = pools.branches;
      } else if (fullTokens[2] === '--detach' || fullTokens[2] === '-d') {
        pool = pools.refs;
      } else {
        pool = [];
      }
    } else if (sub === 'merge') {
      flags = ['--no-ff'];
      pool = pools.refs;
    } else if (sub === 'rebase') {
      pool = pools.refs;
    } else if (sub === 'cherry-pick' || sub === 'revert') {
      pool = pools.hashes;
    } else if (sub === 'reset') {
      flags = ['--hard'];
      pool = pools.refs;
    } else if (sub === 'tag') {
      if (argIndex === 0) flags = ['-d'];
      else pool = pools.refs;
    } else if (sub === 'log') {
      pool = ['--all', '--oneline'];
    }

    let cands;
    if (prefix.startsWith('-')) cands = flags.filter(function (f) { return f.startsWith(prefix); });
    else cands = pool.filter(function (x) { return x.startsWith(prefix); });
    if (!cands.length) return { value: v, candidates: [], changed: false };
    return applyTokenCompletion(baseText, prefix, cands, true, v);
  }

  function applyTokenCompletion(baseText, prefix, candidates, addSpace, originalValue) {
    if (!candidates || !candidates.length) return { value: originalValue != null ? originalValue : baseText + prefix, candidates: [], changed: false };
    const lcp = longestCommonPrefix(candidates);
    if (candidates.length === 1) {
      return { value: baseText + candidates[0] + (addSpace ? ' ' : ''), candidates: candidates, changed: true };
    }
    if (lcp.length > prefix.length) {
      return { value: baseText + lcp, candidates: candidates, changed: true };
    }
    return { value: originalValue != null ? originalValue : baseText + prefix, candidates: candidates, changed: false };
  }

  function handleTabComplete() {
    const before = dom.cmdInput.value;
    const res = completeInput(before);
    if (res.candidates.length > 1 || (!res.changed && res.candidates.length === 0)) {
      // 多候选或没有候选时的提示
    }
    if (res.changed) {
      dom.cmdInput.value = res.value;
      const len = dom.cmdInput.value.length;
      try { dom.cmdInput.setSelectionRange(len, len); } catch (e) { /* ignore */ }
    }
    if (res.candidates.length > 1) {
      const shown = res.candidates.slice(0, 14);
      appendLine('muted', '候选：' + shown.join('   ') + (res.candidates.length > shown.length ? '   … 共 ' + res.candidates.length + ' 项' : ''));
    }
  }

  /* ================================ 事件绑定与初始化 ================================ */

  function bindEvents() {
    dom.inputForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const val = dom.cmdInput.value;
      if (!val.trim()) return;
      executeCommand(val);
    });

    dom.cmdInput.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!cmdHistory.length) return;
        if (histIdx === cmdHistory.length) draftInput = dom.cmdInput.value;
        if (histIdx > 0) histIdx--;
        dom.cmdInput.value = cmdHistory[histIdx];
        const len = dom.cmdInput.value.length;
        try { dom.cmdInput.setSelectionRange(len, len); } catch (err) { /* ignore */ }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (histIdx < cmdHistory.length) {
          histIdx++;
          dom.cmdInput.value = histIdx === cmdHistory.length ? draftInput : cmdHistory[histIdx];
          const len = dom.cmdInput.value.length;
          try { dom.cmdInput.setSelectionRange(len, len); } catch (err) { /* ignore */ }
        }
      } else if (e.key === 'Tab') {
        e.preventDefault();
        handleTabComplete();
      } else if (e.key === 'Escape') {
        closeQuickPopover();
        hideTooltip();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        clearTerminal();
      }
    });

    dom.clearBtn.addEventListener('click', function () {
      clearTerminal();
      dom.cmdInput.focus({ preventScroll: true });
    });

    dom.passNext.addEventListener('click', function () {
      const target = passNextTarget;
      hidePassModal();
      loadMode(target);
    });
    dom.passStay.addEventListener('click', function () { hidePassModal(); });
    dom.passModal.addEventListener('click', function (e) {
      if (e.target === dom.passModal) hidePassModal();
    });

    document.addEventListener('pointerdown', function (e) {
      if (dom.quickPopover.hidden) return;
      if (dom.quickPopover.contains(e.target)) return;
      if (e.target.closest && e.target.closest('.quick-btn')) return; // 由按钮自己处理
      closeQuickPopover();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (modalOpen) { hidePassModal(); return; }
        if (!dom.quickPopover.hidden) { closeQuickPopover(); return; }
      }
    });

    window.addEventListener('resize', function () {
      hideTooltip();
      if (autoFit) fitView(false);
      scrollTerminal();
    });

    bindCanvasInteractions();
  }

  function init() {
    window.__gg = {
      get engine() { return engine; },
      get mode() { return currentMode; },
      get level() { return currentLevel; },
      get ctx() { return currentCtx; },
      get view() { return view; },
      get layout() { return currentLayout; },
      get levelPassed() { return levelPassed; },
      get progress() { return progress; },
      get nodeEls() { return nodeEls; },
      get refEls() { return refEls; },
      get edgeEls() { return edgeEls; },
      run: executeCommand,
      loadMode: loadMode,
      checks: function () { return currentLevel ? currentLevel.checks(engine.repo, currentCtx) : []; },
      completeInput: completeInput,
      fitView: function () { autoFit = true; fitView(false); },
      lastResult: null
    };
    buildQuickBar();
    bindEvents();
    renderModeTabs();
    loadMode('sandbox');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();