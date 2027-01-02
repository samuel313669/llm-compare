/* ============================================================
   07 · Pages & insertion: insert elements, template menu,
        thumbnail drag sorting
   ============================================================ */
'use strict';

/* ---------------- Insert new elements ---------------- */
const INSERT_LABELS = { text: '文本', kpi: 'KPI 卡片', chart: '图表', code: '代码块', shape: '形状', connector: '箭头' };

function insertElementByKind(kind) {
  const slide = currentSlide();
  if (!slide) return null;
  const off = (slide.elements.length % 5) * 16;
  let item = null;
  if (kind === 'text') {
    item = makeText({ x: 200 + off, y: 220 + off, w: 620, h: 96, text: '在这里输入标题文本', font: 'display', size: 40, weight: 800, lineHeight: 1.2, anim: 'fade-up', step: 0 });
  } else if (kind === 'kpi') {
    item = makeKpi({
      x: 260 + off, y: 200 + off, w: 400, h: 260, title: '新增 KPI 指标', value: 128, suffix: '', valueSize: 68,
      delta: '+12.0% YoY', trend: 'up', desc: '在右侧检查器修改数值、前后缀与迷你趋势', spark: [42, 58, 66, 84, 128],
      color: 'accent', bg: 'surface', radius: 20, shadow: true, anim: 'fade-up', step: 0
    });
  } else if (kind === 'chart') {
    item = makeChart({
      x: 180 + off, y: 160 + off, w: 620, h: 360, chartType: 'bar', title: '新增图表标题', unit: '',
      labels: ['Q1', 'Q2', 'Q3', 'Q4'], series: [{ name: '系列 A', color: 'accent', values: [42, 68, 55, 90] }],
      bg: 'surface', radius: 18, shadow: true, anim: 'fade-up', step: 0
    });
  } else if (kind === 'code') {
    item = makeCode({ x: 180 + off, y: 180 + off, w: 640, h: 320, language: 'javascript', title: 'demo.js', showLineNumbers: true, fontSize: 15, radius: 18, shadow: true, anim: 'slide-left', step: 0 });
  } else if (kind === 'shape') {
    item = makeShape({
      x: 420 + off, y: 240 + off, w: 320, h: 180, shapeType: 'roundRect', fill: 'surface', stroke: 'line', strokeWidth: 1.5,
      radius: 20, shadow: true, label: '形状文字', labelSize: 24, labelWeight: 700, labelColor: 'ink', anim: 'zoom', step: 0
    });
  } else if (kind === 'connector') {
    item = makeShape({ x: 360 + off, y: 320 + off, w: 360, h: 36, shapeType: 'connector', stroke: 'accent', strokeWidth: 2.5, arrowHead: true, dash: false, anim: 'fade', step: 0 });
  }
  if (!item) return null;
  item.x = U.clamp(item.x, 0, STAGE_W - item.w);
  item.y = U.clamp(item.y, 0, STAGE_H - item.h);
  slide.elements.push(item);
  S.selection = [item.id];
  S.editingId = null;
  S._lastClick = null;
  commitState();
  renderAll();
  showToast('已插入' + (INSERT_LABELS[kind] || '元素'));
  return item.id;
}

/* ---------------- Page templates ---------------- */
const TEMPLATE_DEFS = [
  {
    id: 'cover',
    name: '封面 · 主题主视觉',
    desc: '大标题 + 进度环 + 副标题',
    icon: 'sparkles',
    build: function () {
      return makeSlide({
        name: '模板 · 封面页', bg: 'hero', transition: 'fade', transitionDuration: 800,
        notes: '开场备注：用一句话点明主题与价值，并提示本页圆环会参与 Magic Move 转场。',
        elements: [
          makeShape({ shapeType: 'roundRect', x: 64, y: 66, w: 46, h: 8, radius: 4, fill: 'accent', stroke: 'none', strokeWidth: 0, anim: 'fade-up', step: 0 }),
          makeText({ x: 124, y: 55, w: 700, h: 28, text: 'SLIDECRAFT STUDIO · 演示文稿', size: 15, weight: 700, letterSpacing: 0.16, color: 'accent', anim: 'fade-up', step: 0 }),
          makeText({ x: 64, y: 180, w: 760, h: 200, text: '在这里输入\n演示主标题', font: 'display', size: 92, weight: 800, lineHeight: 1.08, letterSpacing: -0.02, anim: 'fade-up', step: 0 }),
          makeText({ x: 68, y: 420, w: 680, h: 80, text: '用一句有力的副标题说明本次分享要回答的核心问题。', size: 21, weight: 450, color: 'muted', lineHeight: 1.62, anim: 'fade-up', step: 0 }),
          makeShape({ shapeType: 'ellipse', x: 900, y: 140, w: 320, h: 320, fill: 'accent', stroke: 'none', strokeWidth: 0, opacity: 0.08, anim: 'none', step: 0 }),
          makeShape({ shapeType: 'ring', x: 936, y: 176, w: 248, h: 248, progress: 72, ringWidth: 20, fill: 'accent', track: 'line', label: '72%', sublabel: '关键指标', labelColor: 'ink', labelSize: 48, magicId: 'tpl-ring', anim: 'zoom', step: 0 }),
          makeText({ x: 68, y: 630, w: 600, h: 24, text: '汇报人 · 部门 · 2026', size: 13, weight: 500, color: 'muted', anim: 'fade', step: 0 })
        ]
      });
    }
  },
  {
    id: 'kpi',
    name: '三栏 KPI 突破',
    desc: '标题 + 三张 KPI 卡片，分步展开',
    icon: 'kpi',
    build: function () {
      return makeSlide({
        name: '模板 · 三栏 KPI', bg: 'paper', transition: 'fade', transitionDuration: 700,
        notes: '逐次按 → 展开三组数字，并解释每个指标的业务含义。',
        elements: [
          makeText({ x: 64, y: 52, w: 700, h: 24, text: '01 · 核心指标 / KEY METRICS', size: 13, weight: 700, letterSpacing: 0.16, color: 'accent', anim: 'fade-up', step: 0 }),
          makeText({ x: 64, y: 80, w: 900, h: 66, text: '三个数字，看懂本季度增长', font: 'display', size: 46, weight: 800, lineHeight: 1.15, letterSpacing: -0.015, anim: 'fade-up', step: 0 }),
          makeText({ x: 64, y: 150, w: 820, h: 30, text: '用一组关键指标概括本季度最重要的变化，并给出明确结论。', size: 16, weight: 450, color: 'muted', anim: 'fade-up', step: 0 }),
          makeShape({ shapeType: 'roundRect', x: 64, y: 198, w: 64, h: 6, radius: 3, fill: 'accent', stroke: 'none', strokeWidth: 0, anim: 'none', step: 0 }),
          makeKpi({
            x: 64, y: 250, w: 368, h: 336, title: '核心指标一', value: 128, suffix: '', valueSize: 72,
            delta: '+12.0% YoY', trend: 'up', desc: '一句话说明这个指标意味着什么', spark: [42, 58, 66, 84, 128],
            color: 'accent', bg: 'surface', radius: 20, shadow: true, anim: 'fade-up', step: 1
          }),
          makeKpi({
            x: 456, y: 250, w: 368, h: 336, title: '核心指标二', value: 86.4, decimals: 1, suffix: '%', valueSize: 68,
            delta: '+8.6% YoY', trend: 'up', desc: '用一句补充说明解释口径与变化原因', spark: [40, 52, 61, 74, 86],
            color: 'accent2', bg: 'surface', radius: 20, shadow: true, anim: 'fade-up', step: 2
          }),
          makeKpi({
            x: 848, y: 250, w: 368, h: 336, title: '核心指标三', value: 2.4, decimals: 1, suffix: '×', valueSize: 72,
            delta: '−18% QoQ', trend: 'down', desc: '用一句补充说明点出风险或效率改善', spark: [3.1, 2.9, 2.7, 2.5, 2.4],
            color: 'accent3', bg: 'surface', radius: 20, shadow: true, anim: 'fade-up', step: 3
          }),
          makeText({ x: 64, y: 622, w: 800, h: 24, text: '数据来源：内部经营分析看板 · 2026', size: 12, weight: 500, color: 'muted', anim: 'fade', step: 0 })
        ]
      });
    }
  },
  {
    id: 'chart',
    name: '柱状图数据页',
    desc: '双系列柱状图 + 洞察卡片 + KPI',
    icon: 'chart',
    build: function () {
      return makeSlide({
        name: '模板 · 柱状图数据页', bg: 'paper', transition: 'fade', transitionDuration: 700,
        notes: '先读图例，再解释最大值与同比变化，最后落到右侧的关键洞察。',
        elements: [
          makeText({ x: 64, y: 42, w: 700, h: 24, text: '02 · 数据洞察 / DATA INSIGHT', size: 13, weight: 700, letterSpacing: 0.16, color: 'accent', anim: 'fade-up', step: 0 }),
          makeText({ x: 64, y: 68, w: 1000, h: 56, text: '用一组数据，说明变化趋势', font: 'display', size: 38, weight: 800, lineHeight: 1.15, letterSpacing: -0.01, anim: 'fade-up', step: 0 }),
          makeText({ x: 64, y: 126, w: 980, h: 26, text: '把核心数字放进图表，再用右侧卡片把结论讲清楚。', size: 15, weight: 450, color: 'muted', anim: 'fade-up', step: 0 }),
          makeShape({ shapeType: 'roundRect', x: 64, y: 166, w: 120, h: 6, radius: 3, fill: 'accent', stroke: 'none', strokeWidth: 0, anim: 'none', step: 0 }),
          makeChart({
            x: 64, y: 204, w: 760, h: 380, chartType: 'bar', title: '季度营收趋势（百万元）', unit: '百万元',
            labels: ['Q1', 'Q2', 'Q3', 'Q4'],
            series: [
              { name: '今年', color: 'accent', values: [42, 68, 55, 96] },
              { name: '去年', color: 'accent2', values: [30, 45, 48, 62] }
            ],
            bg: 'surface', radius: 18, shadow: true, anim: 'fade-up', step: 1
          }),
          makeShape({ shapeType: 'roundRect', x: 856, y: 204, w: 360, h: 180, radius: 18, fill: 'surface', stroke: 'line', strokeWidth: 1.2, shadow: false, anim: 'fade-up', step: 2 }),
          makeText({ x: 880, y: 228, w: 280, h: 22, text: '关键洞察', size: 12.5, weight: 700, letterSpacing: 0.08, color: 'accent', anim: 'fade-up', step: 2 }),
          makeText({ x: 880, y: 258, w: 312, h: 104, text: '用两三行文字解释图表背后的业务含义，让数据真正服务于结论。', size: 16, weight: 500, lineHeight: 1.62, anim: 'fade-up', step: 2 }),
          makeKpi({
            x: 856, y: 404, w: 360, h: 180, title: '同比增长', value: 32.4, decimals: 1, prefix: '+', suffix: '%', valueSize: 54,
            delta: '+32.4% YoY', trend: 'up', desc: '核心业务保持高速增长', spark: [21, 24, 27, 30, 32.4],
            color: 'accent', bg: 'surface', radius: 18, shadow: true, anim: 'fade-up', step: 3
          })
        ]
      });
    }
  },
  {
    id: 'outlook',
    name: '战略展望 · 金句收尾',
    desc: '大号引用标题 + 三条展望卡片',
    icon: 'sparkles',
    build: function () {
      const pillar = function (x, idx, year, title, desc, step) {
        return [
          makeShape({ shapeType: 'roundRect', x: x, y: 448, w: 360, h: 152, radius: 18, fill: 'surface', stroke: 'line', strokeWidth: 1.2, shadow: true, anim: 'fade-up', step: step }),
          makeText({ x: x + 24, y: 470, w: 312, h: 22, text: year, size: 13, weight: 800, letterSpacing: 0.1, color: 'accent', anim: 'fade-up', step: step }),
          makeText({ x: x + 24, y: 496, w: 312, h: 34, text: title, font: 'display', size: 21, weight: 800, lineHeight: 1.25, anim: 'fade-up', step: step }),
          makeText({ x: x + 24, y: 540, w: 312, h: 44, text: desc, size: 12.5, weight: 500, color: 'muted', lineHeight: 1.5, anim: 'fade-up', step: step })
        ];
      };
      return makeSlide({
        name: '模板 · 战略展望', bg: 'hero', transition: 'fade', transitionDuration: 800,
        notes: '收束全篇：放慢语速，停顿 2 秒再致谢；三条展望卡片按步展开。',
        elements: [
          makeShape({ shapeType: 'ellipse', x: 960, y: 40, w: 280, h: 280, fill: 'accent', stroke: 'none', strokeWidth: 0, opacity: 0.08, anim: 'none', step: 0 }),
          makeText({ x: 64, y: 48, w: 700, h: 24, text: '05 · 战略展望 / OUTLOOK', size: 13, weight: 700, letterSpacing: 0.16, color: 'accent', anim: 'fade-up', step: 0 }),
          makeText({ x: 64, y: 104, w: 860, h: 200, text: '真正的增长，\n来自==长期主义==。', font: 'display', size: 76, weight: 800, lineHeight: 1.18, letterSpacing: -0.015, anim: 'fade-up', step: 0 }),
          makeText({ x: 66, y: 322, w: 720, h: 76, text: '用一段话总结你的核心主张，让听众带着一个清晰的结论离开。', size: 19, weight: 450, color: 'muted', lineHeight: 1.7, anim: 'fade-up', step: 0 }),
          ...pillar(64, 0, '2027', '第一条关键展望', '一句话说明判断依据与信号', 1),
          ...pillar(460, 1, '2028', '第二条关键展望', '一句话说明判断依据与信号', 2),
          ...pillar(856, 2, '2030', '第三条关键展望', '一句话说明判断依据与信号', 3),
          makeText({ x: 64, y: 660, w: 700, h: 22, text: 'SlideCraft Studio · 谢谢聆听', size: 12, weight: 500, color: 'muted', anim: 'fade', step: 0 }),
          makeText({ x: 956, y: 656, w: 260, h: 26, text: 'THANK YOU', size: 13, weight: 800, letterSpacing: 0.22, color: 'accent', align: 'right', anim: 'fade', step: 0 })
        ]
      });
    }
  }
];

function addTemplateSlide(tplId) {
  const tpl = TEMPLATE_DEFS.find(function (t) { return t.id === tplId; });
  if (!tpl) return null;
  const slide = tpl.build();
  slide.id = U.uid('slide');
  slide.elements.forEach(function (e) { e.id = U.uid(e.type || 'el'); });
  const idx = currentSlideIndex();
  S.deck.slides.splice(idx + 1, 0, slide);
  S.currentSlideId = slide.id;
  S.selection = [];
  S.editingId = null;
  S._lastClick = null;
  commitState();
  renderAll();
  showToast('已从模板新建：' + tpl.name);
  return slide.id;
}

function renderTemplateMenu() {
  const menu = el('templateMenu');
  if (!menu) return;
  menu.classList.add('wide');
  menu.innerHTML = TEMPLATE_DEFS.map(function (t) {
    return '<button type="button" class="menu-item" data-tpl="' + t.id + '"><span class="mi-icon">' + U.icon(t.icon, 12) + '</span>' +
      '<span class="mi-text"><span>' + U.esc(t.name) + '</span><span class="mi-desc">' + U.esc(t.desc) + '</span></span></button>';
  }).join('');
  if (menu.dataset.bound === '1') return;
  menu.dataset.bound = '1';
  menu.addEventListener('click', function (ev) {
    const btn = ev.target.closest('[data-tpl]');
    if (!btn) return;
    closeTemplateMenu();
    addTemplateSlide(btn.dataset.tpl);
  });
}
function closeTemplateMenu() {
  const menu = el('templateMenu');
  if (menu) menu.classList.add('hidden');
}
function toggleTemplateMenu(ev) {
  if (ev) ev.stopPropagation();
  const menu = el('templateMenu');
  if (!menu) return;
  if (menu.classList.contains('hidden')) menu.classList.remove('hidden');
  else menu.classList.add('hidden');
}

/* ---------------- Thumbnail drag sorting ---------------- */
function moveSlideByDrop(srcId, targetId, before) {
  const slides = S.deck.slides;
  const from = slides.findIndex(function (s) { return s.id === srcId; });
  const target = slides.findIndex(function (s) { return s.id === targetId; });
  if (from < 0 || target < 0 || from === target) return false;
  const moving = slides.splice(from, 1)[0];
  let insertAt = slides.findIndex(function (s) { return s.id === targetId; });
  if (insertAt < 0) insertAt = slides.length;
  if (!before) insertAt += 1;
  slides.splice(insertAt, 0, moving);
  commitState();
  renderAll();
  showToast('已调整页面顺序');
  return true;
}

function bindThumbDnD(list) {
  if (!list) return;
  let dragId = null;
  const clearMarks = function () {
    list.querySelectorAll('.thumb-item').forEach(function (it) {
      it.classList.remove('drag-over-top', 'drag-over-bottom', 'dragging');
    });
  };
  list.querySelectorAll('.thumb-item').forEach(function (item) {
    item.addEventListener('dragstart', function (ev) {
      dragId = item.dataset.slideId;
      if (ev.dataTransfer) {
        ev.dataTransfer.effectAllowed = 'move';
        try { ev.dataTransfer.setData('text/plain', dragId); } catch (err) { /* noop */ }
      }
      item.classList.add('dragging');
    });
    item.addEventListener('dragover', function (ev) {
      if (!dragId) return;
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
      list.querySelectorAll('.thumb-item').forEach(function (it) { it.classList.remove('drag-over-top', 'drag-over-bottom'); });
      if (item.dataset.slideId === dragId) return;
      const r = item.getBoundingClientRect();
      const before = ev.clientY < r.top + r.height / 2;
      item.classList.add(before ? 'drag-over-top' : 'drag-over-bottom');
    });
    item.addEventListener('dragleave', function (ev) {
      if (ev.target === item) item.classList.remove('drag-over-top', 'drag-over-bottom');
    });
    item.addEventListener('drop', function (ev) {
      ev.preventDefault();
      const srcId = dragId || (ev.dataTransfer ? ev.dataTransfer.getData('text/plain') : '');
      const targetId = item.dataset.slideId;
      const r = item.getBoundingClientRect();
      const before = ev.clientY < r.top + r.height / 2;
      clearMarks();
      dragId = null;
      if (!srcId || srcId === targetId) return;
      moveSlideByDrop(srcId, targetId, before);
    });
    item.addEventListener('dragend', function () {
      dragId = null;
      clearMarks();
    });
  });
}