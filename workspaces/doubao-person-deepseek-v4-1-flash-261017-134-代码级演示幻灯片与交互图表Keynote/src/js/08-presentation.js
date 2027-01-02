/* ============================================================
   08 · Presentation engine: fullscreen show, step reveals,
        Magic Move cross-slide tweening, fade/push/zoom
        transitions, KPI count-up, chart entrance animation,
        laser pointer, highlighter pen, timer, notes, overview
   ============================================================ */
'use strict';

const PEN_COLORS = [['#ff3b30', '红色'], ['#ffd60a', '黄色'], ['#34c759', '绿色'], ['#39d8ff', '青色']];
const PEN_WIDTHS = [4, 8, 14];

const PS = {
  active: false,
  slideIndex: 0,
  slideId: null,
  step: 0,
  maxStep: 0,
  currentLayer: null,
  transitioning: false,
  transRaf: null,
  laserRaf: null,
  hintTimer: null,
  tool: 'none',
  penColor: '#ffd60a',
  penWidth: 8,
  penDrawing: null,
  ink: {},
  laser: { x: 0, y: 0, trail: [], inStage: false },
  timer: { total: 600, remaining: 600, running: false, interval: null },
  notesOpen: false,
  overviewOpen: false,
  overviewSel: 0,
  popOpen: false
};

function maxStepOf(slide) {
  let m = 0;
  (slide.elements || []).forEach(function (e) { m = Math.max(m, Number(e.step) || 0); });
  return m;
}

function fitPresentStage() {
  const pres = el('presentation');
  const stage = el('presentStage');
  if (!pres || !stage || pres.classList.contains('hidden')) return;
  const vw = window.innerWidth || 1440;
  const vh = window.innerHeight || 900;
  const sc = Math.min(vw / STAGE_W, vh / STAGE_H);
  stage.style.transform = 'translate(-50%, -50%) scale(' + sc + ')';
}

/* ---------------- Toolbar ---------------- */
function timerText() {
  const t = Math.max(0, Math.ceil(PS.timer.remaining));
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
}

function renderPresentToolbar() {
  const tb = el('presentToolbar');
  if (!tb) return;
  const penOptsStyle = PS.tool === 'pen' ? 'inline-flex' : 'none';
  tb.innerHTML =
    '<button type="button" class="pt-btn" data-pt="prev" title="上一页 (←)">' + U.icon('chevron-left', 16) + '</button>' +
    '<button type="button" class="pt-btn" data-pt="next" title="下一步 (→ / 空格)">' + U.icon('chevron-right', 16) + '<span>下一步</span></button>' +
    '<div class="pt-sep"></div>' +
    '<button type="button" class="pt-btn' + (PS.tool === 'laser' ? ' active' : '') + '" data-pt="laser" title="渐隐红光激光笔 (L)">' + U.icon('laser', 16) + '<span>激光笔</span></button>' +
    '<button type="button" class="pt-btn' + (PS.tool === 'pen' ? ' active' : '') + '" data-pt="pen" title="荧光笔批注 (P)">' + U.icon('pen', 16) + '<span>荧光笔</span></button>' +
    '<div class="pen-options" style="display:' + penOptsStyle + '">' +
      PEN_COLORS.map(function (c) {
        return '<button type="button" class="pen-color' + (PS.penColor === c[0] ? ' active' : '') + '" data-pen-color="' + c[0] + '" title="' + c[1] + '" style="background:' + c[0] + '"></button>';
      }).join('') +
      PEN_WIDTHS.map(function (w) {
        return '<button type="button" class="pen-width' + (PS.penWidth === w ? ' active' : '') + '" data-pen-width="' + w + '" title="粗细 ' + w + 'px"><i style="width:' + (w + 2) + 'px;height:' + (w + 2) + 'px"></i></button>';
      }).join('') +
      '<button type="button" class="pt-btn" data-pt="clear" title="清除当前页批注 (C)">' + U.icon('eraser', 15) + '</button>' +
    '</div>' +
    '<div class="pt-sep"></div>' +
    '<button type="button" class="pt-timer' + (PS.timer.remaining <= 30 ? ' warn' : '') + '" data-pt="timer" title="演讲倒计时 (T)">' + U.icon('timer', 15) + '<span id="ptTimerText">' + timerText() + '</span></button>' +
    '<button type="button" class="pt-btn' + (PS.notesOpen ? ' active' : '') + '" data-pt="notes" title="演讲者备注 (N)">' + U.icon('notes', 16) + '</button>' +
    '<button type="button" class="pt-btn" data-pt="overview" title="页面概览 (O)">' + U.icon('overview', 16) + '</button>' +
    '<button type="button" class="pt-btn" data-pt="exit" title="退出放映 (Esc)">' + U.icon('close', 16) + '</button>';
}

/* ---------------- Timer ---------------- */
function refreshTimerUI() {
  const span = el('ptTimerText');
  if (span) span.textContent = timerText();
  const tbtn = document.querySelector('#presentToolbar [data-pt="timer"]');
  if (tbtn) tbtn.classList.toggle('warn', PS.timer.remaining <= 30);
  const toggleBtn = document.querySelector('#presentPop [data-timer-act="toggle"]');
  if (toggleBtn) {
    if (PS.timer.running) toggleBtn.textContent = '暂停';
    else if (PS.timer.remaining < PS.timer.total && PS.timer.remaining > 0) toggleBtn.textContent = '继续';
    else toggleBtn.textContent = '开始';
  }
}
function startTimer() {
  if (PS.timer.remaining <= 0) PS.timer.remaining = PS.timer.total;
  PS.timer.running = true;
  if (PS.timer.interval) clearInterval(PS.timer.interval);
  PS.timer.interval = setInterval(function () {
    if (!PS.timer.running) return;
    PS.timer.remaining = Math.max(0, PS.timer.remaining - 0.2);
    if (PS.timer.remaining <= 0) {
      PS.timer.running = false;
      if (PS.timer.interval) { clearInterval(PS.timer.interval); PS.timer.interval = null; }
    }
    refreshTimerUI();
  }, 200);
  refreshTimerUI();
}
function pauseTimer() {
  PS.timer.running = false;
  if (PS.timer.interval) { clearInterval(PS.timer.interval); PS.timer.interval = null; }
  refreshTimerUI();
}
function resetTimer() {
  pauseTimer();
  PS.timer.remaining = PS.timer.total;
  refreshTimerUI();
}
function renderTimerPop() {
  const pop = el('presentPop');
  if (!pop) return;
  if (!PS.popOpen) { pop.classList.add('hidden'); return; }
  pop.classList.remove('hidden');
  pop.innerHTML =
    '<h4>演讲倒计时</h4>' +
    '<div class="timer-presets">' + [5, 10, 15, 20].map(function (m) {
      return '<button type="button" data-timer-preset="' + m + '">' + m + ' 分钟</button>';
    }).join('') + '</div>' +
    '<div class="timer-custom">' +
      '<input type="number" id="timerMinutes" min="1" max="180" value="' + Math.max(1, Math.round(PS.timer.total / 60)) + '" aria-label="自定义分钟数">' +
      '<span>分钟</span>' +
      '<button type="button" data-timer-act="set">设定并开始</button>' +
    '</div>' +
    '<div class="timer-actions">' +
      '<button type="button" data-timer-act="toggle">开始</button>' +
      '<button type="button" data-timer-act="reset">重置</button>' +
    '</div>';
  refreshTimerUI();
}
function toggleTimerPop() {
  PS.popOpen = !PS.popOpen;
  renderTimerPop();
}
function closeTimerPop() {
  PS.popOpen = false;
  const pop = el('presentPop');
  if (pop) pop.classList.add('hidden');
}

/* ---------------- Notes panel ---------------- */
function updateNotesPanel() {
  const panel = el('presentNotes');
  if (!panel) return;
  if (!PS.notesOpen || !PS.active) { panel.classList.add('hidden'); return; }
  const slides = S.deck.slides;
  const slide = slides[PS.slideIndex];
  const next = slides[PS.slideIndex + 1];
  panel.classList.remove('hidden');
  panel.innerHTML =
    '<h3>SPEAKER NOTES</h3>' +
    '<div class="notes-slide">第 ' + (PS.slideIndex + 1) + ' 页 · ' + U.esc(slide.name) + '</div>' +
    '<div class="notes-body">' + U.esc(slide.notes || '本页暂无备注，可在编辑器右侧检查器的「演讲者备注」中填写。') + '</div>' +
    (next ? '<div class="notes-next"><b>下一页：</b>' + U.esc(next.name) + '</div>' : '');
}
function toggleNotes(force) {
  PS.notesOpen = force !== undefined ? force : !PS.notesOpen;
  updateNotesPanel();
  renderPresentToolbar();
}

/* ---------------- Laser & Pen canvas ---------------- */
function clearCanvasObj(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}
function stagePoint(ev, loose) {
  const stage = el('presentStage');
  if (!stage) return null;
  const r = stage.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const x = (ev.clientX - r.left) / r.width * STAGE_W;
  const y = (ev.clientY - r.top) / r.height * STAGE_H;
  const pad = loose ? 16 : 0;
  if (x < -pad || x > STAGE_W + pad || y < -pad || y > STAGE_H + pad) return null;
  return { x: x, y: y };
}
function redrawPen() {
  const canvas = el('penCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!PS.active) return;
  const strokes = PS.ink[PS.slideId] || [];
  if (!strokes.length) return;
  ctx.save();
  ctx.scale(2, 2);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.94;
  strokes.forEach(function (st) {
    const pts = st.points || [];
    if (!pts.length) return;
    ctx.strokeStyle = st.color;
    ctx.fillStyle = st.color;
    ctx.lineWidth = st.width;
    ctx.shadowColor = st.color;
    ctx.shadowBlur = 10;
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, st.width / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  });
  ctx.restore();
}
function clearInk() {
  PS.ink[PS.slideId] = [];
  PS.penDrawing = null;
  redrawPen();
}

function drawLaser(now) {
  const canvas = el('laserCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!PS.active || PS.tool !== 'laser') return;
  const LIFE = 540;
  const trail = PS.laser.trail;
  while (trail.length && now - trail[0].t > LIFE) trail.shift();
  if (!trail.length && !PS.laser.inStage) return;
  ctx.save();
  ctx.scale(2, 2);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  if (trail.length > 1) {
    /* wide soft glow pass */
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i];
      const age = U.clamp(1 - (now - b.t) / LIFE, 0, 1);
      if (age <= 0.02) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = 'rgba(255, 42, 58, ' + (age * 0.22).toFixed(3) + ')';
      ctx.lineWidth = 20 * age + 6;
      ctx.shadowColor = '#ff2233';
      ctx.shadowBlur = 26;
      ctx.stroke();
    }
    /* bright core pass */
    ctx.shadowBlur = 14;
    ctx.shadowColor = '#ff3344';
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i];
      const age = U.clamp(1 - (now - b.t) / LIFE, 0, 1);
      if (age <= 0.02) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = 'rgba(255, 92, 96, ' + (age * 0.9).toFixed(3) + ')';
      ctx.lineWidth = (7 * age + 1.6) * (PS.laser.width || 1);
      ctx.stroke();
    }
  }
  /* glowing pointer head */
  if (PS.laser.inStage) {
    const hx = PS.laser.x, hy = PS.laser.y;
    ctx.shadowBlur = 0;
    const grad = ctx.createRadialGradient(hx, hy, 0, hx, hy, 34);
    grad.addColorStop(0, 'rgba(255, 235, 235, 0.95)');
    grad.addColorStop(0.16, 'rgba(255, 90, 90, 0.85)');
    grad.addColorStop(0.42, 'rgba(255, 40, 55, 0.35)');
    grad.addColorStop(1, 'rgba(255, 30, 40, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(hx, hy, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = '#ff2d3a';
    ctx.shadowBlur = 24;
    ctx.fillStyle = 'rgba(255, 226, 226, 0.96)';
    ctx.beginPath();
    ctx.arc(hx, hy, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
function startLaserLoop() {
  if (PS.laserRaf) return;
  const loop = function (now) {
    if (!PS.active) { PS.laserRaf = null; return; }
    drawLaser(now);
    PS.laserRaf = requestAnimationFrame(loop);
  };
  PS.laserRaf = requestAnimationFrame(loop);
}
function stopLaserLoop() {
  if (PS.laserRaf) { cancelAnimationFrame(PS.laserRaf); PS.laserRaf = null; }
}

function toggleTool(tool) {
  if (!PS.active) return;
  PS.tool = PS.tool === tool ? 'none' : tool;
  const pres = el('presentation');
  pres.classList.toggle('tool-laser', PS.tool === 'laser');
  pres.classList.toggle('tool-pen', PS.tool === 'pen');
  if (PS.tool !== 'laser') {
    PS.laser.trail = [];
    PS.laser.inStage = false;
    clearCanvasObj(el('laserCanvas'));
  }
  if (PS.tool !== 'pen') PS.penDrawing = null;
  renderPresentToolbar();
}

/* ---------------- Element entrance animations ---------------- */
function playEntrance(node, data) {
  const anim = (data && data.anim) || 'none';
  if (anim === 'none') return;
  node.classList.remove('is-anim-fade', 'is-anim-fade-up', 'is-anim-zoom', 'is-anim-slide-left');
  void node.offsetWidth;
  node.classList.add('is-anim-' + anim);
}

function animateKpiCount(node, data) {
  const numNode = node.querySelector('.kpi-num');
  if (!numNode) return;
  const target = Number(data.value) || 0;
  const decimals = Math.max(0, Number(data.decimals) || 0);
  const dur = 980;
  const start = (window.performance && performance.now) ? performance.now() : Date.now();
  numNode.textContent = U.formatNumber(0, decimals);
  const tick = function (now) {
    if (!node.isConnected) return;
    const t = U.clamp((now - start) / dur, 0, 1);
    const e = U.easeOutCubic(t);
    numNode.textContent = U.formatNumber(target * e, decimals);
    if (t < 1) requestAnimationFrame(tick);
    else numNode.textContent = U.formatNumber(target, decimals);
  };
  requestAnimationFrame(tick);
}

function animateChartEntrance(node, data) {
  if (!node.querySelector('.chart-svg-wrap')) return;
  const base = chartDataValues(data);
  const isDonut = data.chartType === 'donut';
  const dur = 880;
  const start = (window.performance && performance.now) ? performance.now() : Date.now();
  const tick = function (now) {
    if (!node.isConnected) return;
    const t = U.clamp((now - start) / dur, 0, 1);
    const e = U.easeOutCubic(t);
    if (isDonut) {
      setChartNodeValues(node, data, base, e);
    } else {
      const vals = base.map(function (arr) {
        return arr.map(function (v) { return (Number(v) || 0) * e; });
      });
      setChartNodeValues(node, data, vals, 1);
    }
    if (t < 1) requestAnimationFrame(tick);
    else setChartNodeValues(node, data, null, 1);
  };
  requestAnimationFrame(tick);
}

function beginSlideAnimations(layer, slide) {
  const slideEl = layer.querySelector('.slide');
  if (!slideEl) return;
  slideEl.querySelectorAll('.el').forEach(function (node) {
    const s = Number(node.dataset.step) || 0;
    if (s > PS.step) return;
    const data = slide.elements.find(function (e) { return e.id === node.dataset.id; });
    if (!data) return;
    const magicDone = node.dataset.magicDone === '1';
    if (!magicDone && node.dataset.played !== '1') {
      node.dataset.played = '1';
      playEntrance(node, data);
    }
    if (!magicDone) {
      if (data.type === 'kpi') animateKpiCount(node, data);
      if (data.type === 'chart') animateChartEntrance(node, data);
    }
  });
}

function applyStepState(layer, step, animateNew) {
  if (!layer) return;
  const slideEl = layer.querySelector('.slide');
  const slide = S.deck.slides[PS.slideIndex];
  if (!slideEl || !slide) return;
  slideEl.querySelectorAll('.el').forEach(function (node) {
    const s = Number(node.dataset.step) || 0;
    if (s > step) {
      node.style.visibility = 'hidden';
      node.classList.remove('is-anim-fade', 'is-anim-fade-up', 'is-anim-zoom', 'is-anim-slide-left');
      return;
    }
    node.style.visibility = 'visible';
    if (s === step && animateNew && s > 0 && node.dataset.played !== '1') {
      node.dataset.played = '1';
      const data = slide.elements.find(function (e) { return e.id === node.dataset.id; });
      if (data) {
        playEntrance(node, data);
        if (data.type === 'kpi') animateKpiCount(node, data);
        if (data.type === 'chart') animateChartEntrance(node, data);
      }
    }
  });
}

/* ---------------- Magic Move ---------------- */
const MAGIC_COLOR_FIELDS = {
  text: ['color', 'bg'],
  kpi: ['color', 'bg'],
  chart: ['bg'],
  code: [],
  shape: ['fill', 'stroke', 'track', 'labelColor']
};

function mixColorVal(a, b, t) {
  if (a === b) return b;
  if ((a === 'none' || a === 'transparent') && (b === 'none' || b === 'transparent')) return b;
  const ca = U.resolveColor(a), cb = U.resolveColor(b);
  if (U.isHex(ca) && U.isHex(cb)) {
    const pa = U.hexToRgb(ca), pb = U.hexToRgb(cb);
    if (pa && pb) return U.rgbToHex(U.lerp(pa.r, pb.r, t), U.lerp(pa.g, pb.g, t), U.lerp(pa.b, pb.b, t));
  }
  return t < 0.5 ? a : b;
}

function findMagicPairs(prevSlide, nextSlide) {
  const used = {};
  const pairs = [];
  (nextSlide.elements || []).forEach(function (n) {
    let p = null;
    if (n.magicId) {
      p = (prevSlide.elements || []).find(function (e) { return e.magicId === n.magicId && !used[e.id]; }) || null;
    }
    if (!p && n.tag) {
      p = (prevSlide.elements || []).find(function (e) { return e.tag === n.tag && !used[e.id]; }) || null;
    }
    if (p) { used[p.id] = true; pairs.push({ prev: p, next: n }); }
  });
  return pairs;
}

function lerpElPair(p, n, t) {
  const e = U.clone(n);
  const lp = function (a, b) { return U.lerp(Number(a) || 0, Number(b) || 0, t); };
  e.x = lp(p.x, n.x);
  e.y = lp(p.y, n.y);
  e.w = Math.max(8, lp(p.w, n.w));
  e.h = Math.max(8, lp(p.h, n.h));
  e.opacity = lp(p.opacity === undefined ? 1 : p.opacity, n.opacity === undefined ? 1 : n.opacity, t);
  (MAGIC_COLOR_FIELDS[n.type] || []).forEach(function (f) {
    if (p[f] !== undefined && n[f] !== undefined) e[f] = mixColorVal(p[f], n[f], t);
  });
  if (p.type === 'shape' && n.type === 'shape' && p.shapeType === n.shapeType) {
    e.radius = lp(p.radius, n.radius);
    e.strokeWidth = lp(p.strokeWidth, n.strokeWidth);
    if (n.shapeType === 'ring') {
      e.progress = lp(p.progress, n.progress);
      e.ringWidth = lp(p.ringWidth, n.ringWidth);
      e.labelSize = lp(p.labelSize, n.labelSize);
      e.label = t < 0.5 ? (p.label || n.label) : (n.label || p.label);
      e.sublabel = t < 0.5 ? (p.sublabel || n.sublabel) : (n.sublabel || p.sublabel);
    }
  }
  if (p.type === 'kpi' && n.type === 'kpi') {
    e.value = lp(p.value, n.value);
    e.valueSize = lp(p.valueSize, n.valueSize);
    e.radius = lp(p.radius, n.radius);
    e.decimals = Number(n.decimals) || 0;
  }
  if (p.type === 'text' && n.type === 'text') {
    e.size = lp(p.size, n.size);
    e.letterSpacing = lp(p.letterSpacing, n.letterSpacing);
    e.lineHeight = lp(p.lineHeight, n.lineHeight);
  }
  return e;
}

function runMagicMove(prevLayer, newLayer, prevSlide, nextSlide, duration, done) {
  const pairs = findMagicPairs(prevSlide, nextSlide);
  const prevNodes = {}, nextNodes = {};
  prevLayer.querySelectorAll('.el').forEach(function (n) { prevNodes[n.dataset.id] = n; });
  newLayer.querySelectorAll('.el').forEach(function (n) { nextNodes[n.dataset.id] = n; });
  const prevMatched = {};
  const nextMatched = {};
  pairs.forEach(function (pr) { prevMatched[pr.prev.id] = true; nextMatched[pr.next.id] = true; });

  /* prev layer: everything visible, no CSS entrance leftovers */
  prevLayer.querySelectorAll('.el').forEach(function (n) {
    n.style.visibility = 'visible';
    n.style.animation = 'none';
    n.classList.remove('is-anim-fade', 'is-anim-fade-up', 'is-anim-zoom', 'is-anim-slide-left');
  });
  Object.keys(prevMatched).forEach(function (id) {
    if (prevNodes[id]) prevNodes[id].style.visibility = 'hidden';
  });

  /* prev-only elements fade out */
  const prevOnly = (prevSlide.elements || []).filter(function (e) { return !prevMatched[e.id]; });

  /* new layer: matched hidden (they fly in #presentMagic), next-only fade in */
  const nextOnlyVisible = [];
  const slideElNew = newLayer.querySelector('.slide');
  newLayer.querySelectorAll('.el').forEach(function (node) {
    node.style.animation = 'none';
    if (nextMatched[node.dataset.id]) { node.style.visibility = 'hidden'; return; }
    const s = Number(node.dataset.step) || 0;
    if (s > PS.step) { node.style.visibility = 'hidden'; return; }
    const data = nextSlide.elements.find(function (e) { return e.id === node.dataset.id; });
    if (!data) return;
    node.dataset.played = '1';
    nextOnlyVisible.push({ data: data, node: node });
    node.style.visibility = 'visible';
    node.style.opacity = '0';
  });

  /* background crossfade div under the incoming layer */
  const bgColor = U.resolveColor(nextSlide.bg || 'paper');
  const bgDiv = document.createElement('div');
  bgDiv.className = 'magic-bg';
  bgDiv.style.cssText = 'position:absolute;inset:0;background:' + bgColor + ';opacity:0;pointer-events:none;';
  if (slideElNew) {
    slideElNew.style.background = 'transparent';
    slideElNew.dataset.magicBg = '1';
  }
  newLayer.parentNode.insertBefore(bgDiv, newLayer);

  const magicLayer = el('presentMagic');
  magicLayer.innerHTML = '';
  const start = (window.performance && performance.now) ? performance.now() : Date.now();

  const frame = function (now) {
    const raw = U.clamp((now - start) / duration, 0, 1);
    const e = U.easeInOutCubic(raw);
    /* flying matched elements */
    const frag = document.createDocumentFragment();
    pairs.forEach(function (pair) {
      const interp = lerpElPair(pair.prev, pair.next, e);
      frag.appendChild(renderElementDOM(interp, nextSlide, { mode: 'present' }));
    });
    magicLayer.innerHTML = '';
    magicLayer.appendChild(frag);
    bgDiv.style.opacity = String(U.clamp(raw / 0.85, 0, 1));
    /* old-only fade out */
    const fadeOut = 1 - U.clamp(raw / 0.55, 0, 1);
    prevOnly.forEach(function (pe) {
      const node = prevNodes[pe.id];
      if (node) node.style.opacity = String((pe.opacity === undefined ? 1 : Number(pe.opacity)) * fadeOut);
    });
    /* new-only fade in (after 30%) */
    const fadeIn = U.clamp((raw - 0.3) / 0.7, 0, 1);
    nextOnlyVisible.forEach(function (item) {
      item.node.style.opacity = String((item.data.opacity === undefined ? 1 : Number(item.data.opacity)) * fadeIn);
    });

    if (raw < 1) {
      PS.transRaf = requestAnimationFrame(frame);
      return;
    }
    /* ---- finalize ---- */
    PS.transRaf = null;
    magicLayer.innerHTML = '';
    if (bgDiv.parentNode) bgDiv.parentNode.removeChild(bgDiv);
    if (slideElNew) { slideElNew.style.background = ''; delete slideElNew.dataset.magicBg; }
    pairs.forEach(function (pair) {
      const node = nextNodes[pair.next.id];
      if (!node) return;
      const s = Number(node.dataset.step) || 0;
      node.style.visibility = s > PS.step ? 'hidden' : 'visible';
      node.style.opacity = String(pair.next.opacity === undefined ? 1 : pair.next.opacity);
      node.dataset.magicDone = '1';
    });
    nextOnlyVisible.forEach(function (item) {
      item.node.style.opacity = String(item.data.opacity === undefined ? 1 : item.data.opacity);
    });
    if (prevLayer.parentNode) prevLayer.parentNode.removeChild(prevLayer);
    PS.transitioning = false;
    if (typeof done === 'function') done();
  };
  PS.transRaf = requestAnimationFrame(frame);
}

/* ---------------- Simple transitions ---------------- */
function runTransition(prevLayer, newLayer, type, duration, dir, done) {
  if (type === 'none' || duration <= 0) {
    if (prevLayer && prevLayer.parentNode) prevLayer.parentNode.removeChild(prevLayer);
    if (newLayer) { newLayer.style.opacity = '1'; newLayer.style.transform = ''; }
    if (typeof done === 'function') done();
    return;
  }
  newLayer.style.opacity = type === 'push' ? '1' : '0';
  if (type === 'push') newLayer.style.transform = 'translateX(' + ((dir < 0 ? -1 : 1) * 100) + '%)';
  if (type === 'zoom') newLayer.style.transform = 'scale(1.1)';
  const start = (window.performance && performance.now) ? performance.now() : Date.now();
  const frame = function (now) {
    const raw = U.clamp((now - start) / duration, 0, 1);
    const e = U.easeInOutCubic(raw);
    if (type === 'fade') {
      prevLayer.style.opacity = String(1 - e);
      newLayer.style.opacity = String(e);
    } else if (type === 'push') {
      const d = dir < 0 ? 1 : -1;
      prevLayer.style.transform = 'translateX(' + (d * 100 * e) + '%)';
      newLayer.style.transform = 'translateX(' + (-d * 100 * (1 - e)) + '%)';
    } else if (type === 'zoom') {
      prevLayer.style.opacity = String(1 - e);
      prevLayer.style.transform = 'scale(' + (1 - 0.08 * e).toFixed(4) + ')';
      newLayer.style.opacity = String(e);
      newLayer.style.transform = 'scale(' + (1.1 - 0.1 * e).toFixed(4) + ')';
    }
    if (raw < 1) {
      PS.transRaf = requestAnimationFrame(frame);
      return;
    }
    PS.transRaf = null;
    if (prevLayer && prevLayer.parentNode) prevLayer.parentNode.removeChild(prevLayer);
    newLayer.style.opacity = '1';
    newLayer.style.transform = '';
    PS.transitioning = false;
    if (typeof done === 'function') done();
  };
  PS.transRaf = requestAnimationFrame(frame);
}

function finalizeTransition() {
  if (PS.transRaf) { cancelAnimationFrame(PS.transRaf); PS.transRaf = null; }
  const magic = el('presentMagic');
  if (magic) magic.innerHTML = '';
  const layers = el('presentLayers');
  if (layers) {
    Array.prototype.slice.call(layers.children).forEach(function (ch) {
      if (ch === PS.currentLayer) return;
      ch.remove();
    });
  }
  if (PS.currentLayer) {
    PS.currentLayer.style.opacity = '1';
    PS.currentLayer.style.transform = '';
    const sl = PS.currentLayer.querySelector('.slide');
    if (sl && sl.dataset.magicBg === '1') { sl.style.background = ''; delete sl.dataset.magicBg; }
    const slide = S.deck.slides[PS.slideIndex];
    const step = PS.step;
    PS.currentLayer.querySelectorAll('.el').forEach(function (node) {
      const s = Number(node.dataset.step) || 0;
      node.style.visibility = s > step ? 'hidden' : 'visible';
    });
    if (slide) {
      PS.currentLayer.querySelectorAll('.el').forEach(function (node) {
        const data = slide.elements.find(function (e) { return e.id === node.dataset.id; });
        const s = Number(node.dataset.step) || 0;
        if (data && s <= step) {
          const op = data.opacity === undefined ? 1 : Number(data.opacity);
          if (node.dataset.magicDone === '1' || node.dataset.played === '1') node.style.opacity = String(op);
          node.style.animation = 'none';
        }
      });
    }
  }
  PS.transitioning = false;
}

/* ---------------- Slide navigation ---------------- */
function createSlideLayer(slide) {
  const layer = document.createElement('div');
  layer.className = 'present-slide-layer';
  layer.dataset.slideId = slide.id;
  layer.style.opacity = '1';
  const slideEl = renderSlideDOM(slide, { mode: 'present' });
  layer.appendChild(slideEl);
  return layer;
}

function applyInitialVisibility(slideEl, slide, step) {
  if (!slideEl) return;
  slideEl.querySelectorAll('.el').forEach(function (node) {
    const s = Number(node.dataset.step) || 0;
    node.style.visibility = s > step ? 'hidden' : 'visible';
  });
}

function markAllPlayed(slideEl) {
  if (!slideEl) return;
  slideEl.querySelectorAll('.el').forEach(function (node) {
    node.dataset.played = '1';
    node.style.animation = 'none';
    const s = Number(node.dataset.step) || 0;
    node.style.visibility = 'visible';
    node.classList.remove('is-anim-fade', 'is-anim-fade-up', 'is-anim-zoom', 'is-anim-slide-left');
  });
}

function updatePresentChrome() {
  const slides = S.deck.slides;
  const idx = PS.slideIndex;
  const now = el('presentPageNow');
  if (now) now.textContent = (idx + 1 < 10 ? '0' : '') + (idx + 1);
  const tot = el('presentPageTotal');
  if (tot) tot.textContent = (slides.length < 10 ? '0' : '') + slides.length;
  const bar = el('presentProgressBar');
  if (bar) bar.style.width = (((idx + 1) / slides.length) * 100).toFixed(2) + '%';
  const pdt = el('presentDeckTitle');
  if (pdt) pdt.textContent = S.deck.meta.title;
  updateOverviewActive();
}

function goToSlide(index, opts) {
  opts = opts || {};
  if (!PS.active) return;
  const slides = S.deck.slides;
  if (!slides.length) return;
  index = U.clamp(index, 0, slides.length - 1);
  if (index === PS.slideIndex && PS.slideId === slides[index].id && !opts.force) return;
  finalizeTransition();
  const prevIndex = PS.slideIndex;
  const prevSlide = slides[prevIndex];
  const prevLayer = PS.currentLayer;
  const nextSlide = slides[index];
  const dir = opts.dir !== undefined ? opts.dir : (index >= prevIndex ? 1 : -1);
  PS.slideIndex = index;
  PS.slideId = nextSlide.id;
  PS.maxStep = maxStepOf(nextSlide);
  PS.step = opts.revealAll ? PS.maxStep : 0;
  PS.revealAll = !!opts.revealAll;
  const layer = createSlideLayer(nextSlide);
  applyInitialVisibility(layer.querySelector('.slide'), nextSlide, PS.step);
  el('presentLayers').appendChild(layer);
  PS.currentLayer = layer;
  PS.transitioning = true;
  if (PS.popOpen) closeTimerPop();
  updatePresentChrome();
  redrawPen();
  updateNotesPanel();

  const type = nextSlide.transition || 'fade';
  const dur = U.clamp(Number(nextSlide.transitionDuration) || 700, 120, 2600);
  const finish = function () {
    PS.transitioning = false;
    if (opts.revealAll) markAllPlayed(layer.querySelector('.slide'));
    else beginSlideAnimations(layer, nextSlide);
  };
  if (opts.noAnim) {
    runTransition(prevLayer, layer, 'none', 0, dir, finish);
  } else if (type === 'magic' && prevLayer) {
    runMagicMove(prevLayer, layer, prevSlide, nextSlide, dur, finish);
  } else {
    runTransition(prevLayer, layer, type, dur, dir, finish);
  }
}

function nextStep() {
  if (!PS.active || PS.overviewOpen || PS.transitioning) return;
  if (PS.step < PS.maxStep) {
    PS.step += 1;
    applyStepState(PS.currentLayer, PS.step, true);
    return;
  }
  if (PS.slideIndex < S.deck.slides.length - 1) goToSlide(PS.slideIndex + 1);
}

function prevStep() {
  if (!PS.active || PS.overviewOpen || PS.transitioning) return;
  if (PS.step > 0 && !(PS.revealAll && PS.step === PS.maxStep)) {
    PS.step -= 1;
    applyStepState(PS.currentLayer, PS.step, false);
    return;
  }
  if (PS.slideIndex > 0) goToSlide(PS.slideIndex - 1, { revealAll: true, dir: -1 });
}

/* ---------------- Overview grid ---------------- */
function toggleOverview(force) {
  if (!PS.active) return;
  const open = force !== undefined ? force : !PS.overviewOpen;
  const ov = el('presentOverview');
  if (!ov) return;
  if (!open) {
    ov.classList.add('hidden');
    ov.innerHTML = '';
    PS.overviewOpen = false;
    return;
  }
  PS.overviewOpen = true;
  PS.overviewSel = PS.slideIndex;
  ov.innerHTML = '<div class="overview-head"><h2>页面概览</h2><span class="ov-hint">点击缩略图跳转 · 方向键选择 · Enter 确认 · Esc 返回</span></div>' +
    '<div class="overview-grid">' + S.deck.slides.map(function (slide, i) {
      const idxTxt = (i + 1 < 10 ? '0' : '') + (i + 1);
      return '<div class="overview-card' + (i === PS.slideIndex ? ' active' : '') + '" data-ov-idx="' + i + '">' +
        '<div class="thumb-canvas"></div>' +
        '<span class="overview-num">' + idxTxt + '</span>' +
        '<span class="overview-name">' + U.esc(slide.name) + '</span>' +
        '</div>';
    }).join('') + '</div>';
  const cards = ov.querySelectorAll('.overview-card');
  cards.forEach(function (card) {
    const i = Number(card.dataset.ovIdx);
    card.querySelector('.thumb-canvas').appendChild(renderSlideDOM(S.deck.slides[i], { mode: 'thumb' }));
  });
  ov.classList.remove('hidden');
  fitMiniScales(ov);
  requestAnimationFrame(function () { fitMiniScales(ov); });
  const selCard = ov.querySelector('.overview-card[data-ov-idx="' + PS.overviewSel + '"]');
  if (selCard && selCard.scrollIntoView) selCard.scrollIntoView({ block: 'nearest' });
}

function updateOverviewActive() {
  const ov = el('presentOverview');
  if (!ov || !PS.overviewOpen) return;
  ov.querySelectorAll('.overview-card').forEach(function (card) {
    card.classList.toggle('active', Number(card.dataset.ovIdx) === PS.overviewSel);
  });
}
function moveOverviewSel(delta) {
  const cards = document.querySelectorAll('#presentOverview .overview-card');
  if (!cards.length) return;
  PS.overviewSel = (PS.overviewSel + delta + cards.length) % cards.length;
  updateOverviewActive();
  const sel = cards[PS.overviewSel];
  if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' });
}
function jumpToOverviewSel() {
  const idx = PS.overviewSel;
  toggleOverview(false);
  goToSlide(idx, { revealAll: true });
}

/* ---------------- Enter / exit ---------------- */
function enterPresentation(startIndex) {
  if (PS.active) return;
  flushPendingCommit();
  const slides = S.deck.slides;
  if (!slides.length) return;
  if (S._inline && typeof finishInlineEdit === 'function') finishInlineEdit(true);
  if (typeof closeTemplateMenu === 'function') closeTemplateMenu();
  let idx = startIndex !== undefined ? startIndex : currentSlideIndex();
  idx = U.clamp(idx, 0, slides.length - 1);
  S.presenting = true;
  PS.active = true;
  PS.slideIndex = idx;
  PS.slideId = slides[idx].id;
  PS.currentLayer = null;
  PS.transitioning = false;
  PS.transRaf = null;
  PS.tool = 'none';
  PS.penDrawing = null;
  PS.notesOpen = false;
  PS.overviewOpen = false;
  PS.popOpen = false;
  PS.laser.trail = [];
  PS.laser.inStage = false;
  PS.maxStep = maxStepOf(slides[idx]);
  PS.step = 0;

  const pres = el('presentation');
  pres.classList.remove('hidden', 'tool-laser', 'tool-pen');
  pres.setAttribute('aria-hidden', 'false');
  el('presentLayers').innerHTML = '';
  el('presentMagic').innerHTML = '';
  el('presentOverview').classList.add('hidden');
  el('presentNotes').classList.add('hidden');
  el('presentPop').classList.add('hidden');
  const hint = el('presentHint');
  if (hint) {
    hint.classList.remove('gone');
    hint.innerHTML = '<kbd>←</kbd><kbd>→</kbd> 翻页 / 步进<span class="dot"></span><kbd>L</kbd> 激光笔<span class="dot"></span><kbd>P</kbd> 荧光笔<span class="dot"></span><kbd>N</kbd> 备注<span class="dot"></span><kbd>O</kbd> 概览<span class="dot"></span><kbd>Esc</kbd> 退出';
  }
  renderPresentToolbar();
  fitPresentStage();
  clearCanvasObj(el('penCanvas'));
  clearCanvasObj(el('laserCanvas'));

  /* initial slide */
  const slide = slides[idx];
  const layer = createSlideLayer(slide);
  applyInitialVisibility(layer.querySelector('.slide'), slide, 0);
  el('presentLayers').appendChild(layer);
  PS.currentLayer = layer;
  updatePresentChrome();
  redrawPen();
  updateNotesPanel();
  requestAnimationFrame(function () { beginSlideAnimations(layer, slide); });

  startLaserLoop();
  if (PS.hintTimer) clearTimeout(PS.hintTimer);
  PS.hintTimer = setTimeout(function () {
    const h = el('presentHint');
    if (h && PS.active) h.classList.add('gone');
  }, 4200);
  try {
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      const pr = document.documentElement.requestFullscreen();
      if (pr && pr.catch) pr.catch(function () { /* fullscreen optional */ });
    }
  } catch (err) { /* fullscreen optional */ }
}

function exitPresentation() {
  if (!PS.active) return;
  if (PS.transRaf) { cancelAnimationFrame(PS.transRaf); PS.transRaf = null; }
  if (PS.hintTimer) { clearTimeout(PS.hintTimer); PS.hintTimer = null; }
  pauseTimer();
  stopLaserLoop();
  PS.laser.trail = [];
  PS.laser.inStage = false;
  PS.penDrawing = null;
  PS.tool = 'none';
  PS.notesOpen = false;
  PS.overviewOpen = false;
  PS.popOpen = false;
  PS.active = false;
  S.presenting = false;

  const pres = el('presentation');
  pres.classList.add('hidden');
  pres.classList.remove('tool-laser', 'tool-pen');
  pres.setAttribute('aria-hidden', 'true');
  el('presentMagic').innerHTML = '';
  el('presentLayers').innerHTML = '';
  el('presentOverview').classList.add('hidden');
  el('presentNotes').classList.add('hidden');
  el('presentPop').classList.add('hidden');
  PS.currentLayer = null;

  if (S.deck.slides.some(function (s) { return s.id === PS.slideId; })) S.currentSlideId = PS.slideId;
  S.selection = [];
  S.editingId = null;
  renderAll();
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      const pr = document.exitFullscreen();
      if (pr && pr.catch) pr.catch(function () { /* noop */ });
    }
  } catch (err) { /* noop */ }
}

/* ---------------- Event binding ---------------- */
function onPresentPointerDown(ev) {
  if (!PS.active || PS.overviewOpen) return;
  if (ev.target.closest('.present-toolbar, .present-notes, .present-pop, .present-overview, .present-top')) return;
  if (PS.tool === 'pen') {
    const p = stagePoint(ev, false);
    if (!p) return;
    ev.preventDefault();
    if (!PS.ink[PS.slideId]) PS.ink[PS.slideId] = [];
    PS.penDrawing = { color: PS.penColor, width: PS.penWidth, points: [p] };
    PS.ink[PS.slideId].push(PS.penDrawing);
    redrawPen();
  }
}
function onPresentPointerMove(ev) {
  if (!PS.active) return;
  if (PS.tool === 'laser') {
    const p = stagePoint(ev, true);
    if (p) {
      const now = (window.performance && performance.now) ? performance.now() : Date.now();
      PS.laser.trail.push({ x: p.x, y: p.y, t: now });
      if (PS.laser.trail.length > 90) PS.laser.trail.shift();
      PS.laser.x = p.x;
      PS.laser.y = p.y;
      PS.laser.inStage = true;
    } else {
      PS.laser.inStage = false;
    }
  }
  if (PS.tool === 'pen' && PS.penDrawing) {
    const p = stagePoint(ev, false);
    if (!p) return;
    const pts = PS.penDrawing.points;
    const last = pts[pts.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) < 1.2) return;
    pts.push(p);
    redrawPen();
  }
}
function onPresentPointerUp() {
  if (PS.penDrawing) PS.penDrawing = null;
}

function bindPresentationKeys() {
  document.addEventListener('keydown', function (ev) {
    if (!PS.active) {
      if (ev.key === 'F5') {
        ev.preventDefault();
        enterPresentation();
      }
      return;
    }
    const t = ev.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) {
      if (ev.key === 'Escape') { ev.preventDefault(); t.blur(); closeTimerPop(); }
      return;
    }
    const key = ev.key;
    if (PS.overviewOpen) {
      if (key === 'Escape' || key === 'o' || key === 'O') { ev.preventDefault(); toggleOverview(false); return; }
      if (key === 'ArrowRight' || key === 'ArrowDown' || key === ' ' || key === 'PageDown') { ev.preventDefault(); moveOverviewSel(1); return; }
      if (key === 'ArrowLeft' || key === 'ArrowUp' || key === 'PageUp') { ev.preventDefault(); moveOverviewSel(-1); return; }
      if (key === 'Enter') { ev.preventDefault(); jumpToOverviewSel(); return; }
      return;
    }
    if (key === 'Escape') {
      ev.preventDefault();
      if (PS.popOpen) { closeTimerPop(); return; }
      if (PS.notesOpen) { toggleNotes(false); return; }
      exitPresentation();
      return;
    }
    if (key === 'ArrowRight' || key === 'ArrowDown' || key === 'PageDown') { ev.preventDefault(); nextStep(); return; }
    if (key === 'ArrowLeft' || key === 'ArrowUp' || key === 'PageUp') { ev.preventDefault(); prevStep(); return; }
    if (key === ' ') { ev.preventDefault(); if (ev.shiftKey) prevStep(); else nextStep(); return; }
    if (key === 'Home') { ev.preventDefault(); goToSlide(0, { revealAll: true, dir: -1 }); return; }
    if (key === 'End') { ev.preventDefault(); goToSlide(S.deck.slides.length - 1, { revealAll: true }); return; }
    const k = key.toLowerCase();
    if (k === 'l') { toggleTool('laser'); return; }
    if (k === 'p') { toggleTool('pen'); return; }
    if (k === 'c') { clearInk(); return; }
    if (k === 'n') { toggleNotes(); return; }
    if (k === 'o') { toggleOverview(true); return; }
    if (k === 't') { toggleTimerPop(); return; }
  });

  /* toolbar clicks */
  const toolbar = el('presentToolbar');
  if (toolbar) {
    toolbar.addEventListener('click', function (ev) {
      const colorBtn = ev.target.closest('[data-pen-color]');
      if (colorBtn) { PS.penColor = colorBtn.dataset.penColor; renderPresentToolbar(); return; }
      const widthBtn = ev.target.closest('[data-pen-width]');
      if (widthBtn) { PS.penWidth = Number(widthBtn.dataset.penWidth); renderPresentToolbar(); return; }
      const ptBtn = ev.target.closest('[data-pt]');
      if (!ptBtn) return;
      const act = ptBtn.dataset.pt;
      if (act === 'prev') prevStep();
      else if (act === 'next') nextStep();
      else if (act === 'laser') toggleTool('laser');
      else if (act === 'pen') toggleTool('pen');
      else if (act === 'clear') clearInk();
      else if (act === 'timer') toggleTimerPop();
      else if (act === 'notes') toggleNotes();
      else if (act === 'overview') toggleOverview(true);
      else if (act === 'exit') exitPresentation();
    });
  }

  /* timer popover */
  const pop = el('presentPop');
  if (pop) {
    pop.addEventListener('click', function (ev) {
      const preset = ev.target.closest('[data-timer-preset]');
      if (preset) {
        PS.timer.total = Number(preset.dataset.timerPreset) * 60;
        PS.timer.remaining = PS.timer.total;
        startTimer();
        const input = el('timerMinutes');
        if (input) input.value = preset.dataset.timerPreset;
        return;
      }
      const act = ev.target.closest('[data-timer-act]');
      if (!act) return;
      const kind = act.dataset.timerAct;
      if (kind === 'set') {
        const input = el('timerMinutes');
        const mins = U.clamp(Number(input && input.value) || 10, 1, 180);
        PS.timer.total = mins * 60;
        PS.timer.remaining = PS.timer.total;
        startTimer();
      } else if (kind === 'toggle') {
        if (PS.timer.running) pauseTimer(); else startTimer();
      } else if (kind === 'reset') {
        resetTimer();
      }
    });
  }

  /* overview clicks */
  const ov = el('presentOverview');
  if (ov) {
    ov.addEventListener('click', function (ev) {
      const card = ev.target.closest('.overview-card');
      if (!card) return;
      const idx = Number(card.dataset.ovIdx);
      toggleOverview(false);
      goToSlide(idx, { revealAll: true });
    });
  }

  /* pointer events on presentation */
  const pres = el('presentation');
  if (pres) {
    pres.addEventListener('pointerdown', onPresentPointerDown);
    pres.addEventListener('pointermove', onPresentPointerMove);
    pres.addEventListener('pointerup', onPresentPointerUp);
    pres.addEventListener('pointercancel', onPresentPointerUp);
    pres.addEventListener('pointerleave', function () {
      PS.laser.inStage = false;
      if (PS.penDrawing) PS.penDrawing = null;
    });
  }
  window.addEventListener('resize', function () {
    if (PS.active) fitPresentStage();
  });
}