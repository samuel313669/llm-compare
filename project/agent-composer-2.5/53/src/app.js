import { ELEMENTS, CATEGORIES, getElementByZ } from './elements-data.js';
import { allGridCells } from './layout.js';
import {
  VIEW_MODES,
  colorForElement,
  phaseAtTemperature,
  kelvinToCelsius,
} from './phase-heatmap.js';
import { configurationForElement } from './electron.js';
import { buildComparison, matchElementQuery } from './compare.js';

const state = {
  mode: VIEW_MODES.category,
  tempK: 298,
  search: '',
  hoverCategory: null,
  selectedZ: null,
  compareOn: false,
  compareA: null,
  compareB: null,
  comparePick: 'a',
};

const els = {
  grid: document.getElementById('periodic-grid'),
  legend: document.getElementById('legend'),
  search: document.getElementById('search'),
  temp: document.getElementById('temp'),
  tempReadout: document.getElementById('temp-readout'),
  viewModes: document.getElementById('view-modes'),
  drawer: document.getElementById('drawer'),
  backdrop: document.getElementById('drawer-backdrop'),
  drawerTitle: document.getElementById('drawer-title'),
  drawerSub: document.getElementById('drawer-sub'),
  drawerConfig: document.getElementById('drawer-config'),
  drawerFacts: document.getElementById('drawer-facts'),
  drawerDiscovery: document.getElementById('drawer-discovery'),
  drawerUses: document.getElementById('drawer-uses'),
  atomCanvas: document.getElementById('atom-canvas'),
  comparePanel: document.getElementById('compare-panel'),
  compareA: document.getElementById('compare-a'),
  compareB: document.getElementById('compare-b'),
  compareBars: document.getElementById('compare-bars'),
};

let atomAnim = null;
const tileByZ = new Map();

const MODE_LABELS = [
  [VIEW_MODES.category, '族分色'],
  [VIEW_MODES.phase, '温度物态'],
  [VIEW_MODES.en, '电负性'],
  [VIEW_MODES.radius, '原子半径'],
  [VIEW_MODES.melting, '熔点'],
];

function fmtTemp(k) {
  const c = kelvinToCelsius(k);
  return `${k.toFixed(0)} K · ${c.toFixed(1)} ℃`;
}

function initModes() {
  MODE_LABELS.forEach(([mode, label]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mode-btn' + (mode === state.mode ? ' active' : '');
    btn.dataset.mode = mode;
    btn.textContent = label;
    btn.addEventListener('click', () => {
      state.mode = mode;
      els.viewModes.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
      refreshTiles();
    });
    els.viewModes.appendChild(btn);
  });
}

function initLegend() {
  Object.entries(CATEGORIES).forEach(([key, cat]) => {
    const wrap = document.createElement('div');
    wrap.className = 'legend-item';
    wrap.dataset.category = key;
    const sw = document.createElement('span');
    sw.className = 'legend-swatch';
    sw.style.background = cat.color;
    wrap.append(sw, document.createTextNode(cat.labelZh));
    wrap.addEventListener('mouseenter', () => {
      state.hoverCategory = key;
      refreshTiles();
    });
    wrap.addEventListener('mouseleave', () => {
      state.hoverCategory = null;
      refreshTiles();
    });
    els.legend.appendChild(wrap);
  });
}

function placeSeriesLabels() {
  const la = document.createElement('div');
  la.className = 'series-label';
  la.style.gridRow = '7';
  la.style.gridColumn = '3';
  la.textContent = '57–71';
  const ac = document.createElement('div');
  ac.className = 'series-label';
  ac.style.gridRow = '9';
  ac.style.gridColumn = '3';
  ac.textContent = '89–103';
  els.grid.append(la, ac);
}

function buildGrid() {
  const occupied = new Set();
  allGridCells().forEach(({ z, row, col, block }) => {
    occupied.add(`${row}:${col}:${block === 'main' ? 'main' : block}`);
    const el = getElementByZ(z);
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'el-tile';
    tile.dataset.z = String(z);
    tile.style.gridRow = String(row + 1);
    tile.style.gridColumn = String(col + 1);
    tile.innerHTML = `<span class="z">${z}</span><span class="sym">${el.symbol}</span><span class="name">${el.nameZh}</span>`;
    tile.addEventListener('click', () => onTileClick(z));
    els.grid.appendChild(tile);
    tileByZ.set(z, tile);
  });
  placeSeriesLabels();
}

function refreshTiles() {
  const q = state.search.trim();
  ELEMENTS.forEach((el) => {
    const tile = tileByZ.get(el.z);
    if (!tile) return;
    const bg = colorForElement(el, state.mode, state.tempK, ELEMENTS);
    tile.style.background = `linear-gradient(145deg, ${bg}ee, ${bg}99)`;
    tile.classList.toggle('dimmed', state.hoverCategory != null && el.category !== state.hoverCategory);
    tile.classList.toggle('highlight', state.hoverCategory != null && el.category === state.hoverCategory);
    const hit = !q || matchElementQuery(el, q);
    tile.classList.toggle('search-hit', !!q && hit);
    tile.style.opacity = q && !hit ? '0.2' : '';
  });
  els.tempReadout.textContent = fmtTemp(state.tempK);
}

function onTileClick(z) {
  if (state.compareOn) {
    const el = getElementByZ(z);
    if (state.comparePick === 'a' || !state.compareA) {
      state.compareA = el;
      state.comparePick = 'b';
    } else {
      state.compareB = el;
      state.comparePick = 'a';
    }
    updateCompareUI();
    if (state.compareA && state.compareB) renderCompareBars();
  }
  openDrawer(z);
}

function openDrawer(z) {
  state.selectedZ = z;
  const el = getElementByZ(z);
  els.drawerTitle.textContent = `${el.symbol} · ${el.nameZh}`;
  els.drawerSub.textContent = `${el.nameEn} · Z = ${el.z}`;
  els.drawerConfig.textContent = configurationForElement(el);
  const phase = phaseAtTemperature(el, state.tempK);
  const mp = el.mp != null ? `${el.mp} K` : '暂无数据';
  const bp = el.bp != null ? `${el.bp} K` : '暂无数据';
  const en = el.en != null ? el.en : '暂无数据';
  const rad = el.radius != null ? `${el.radius} pm` : '暂无数据';
  els.drawerFacts.innerHTML = `
    <dt>相对原子质量</dt><dd>${el.mass}</dd>
    <dt>分类</dt><dd>${CATEGORIES[el.category]?.labelZh ?? el.category}</dd>
    <dt>熔点</dt><dd>${mp}</dd>
    <dt>沸点</dt><dd>${bp}</dd>
    <dt>电负性</dt><dd>${en}</dd>
    <dt>原子半径</dt><dd>${rad}</dd>
    <dt>当前物态 (${state.tempK} K)</dt><dd>${phaseLabel(phase)}</dd>
    <dt>电子层</dt><dd>${el.shells.join(' · ')}</dd>`;
  els.drawerDiscovery.textContent = el.discovery;
  els.drawerUses.textContent = el.uses;
  els.drawer.classList.add('open');
  els.backdrop.classList.add('open');
  els.drawer.setAttribute('aria-hidden', 'false');
  startAtomAnim(el);
}

function phaseLabel(p) {
  return { solid: '固态', liquid: '液态', gas: '气态', unknown: '暂无数据' }[p] ?? p;
}

function closeDrawer() {
  els.drawer.classList.remove('open');
  els.backdrop.classList.remove('open');
  els.drawer.setAttribute('aria-hidden', 'true');
  stopAtomAnim();
}

function startAtomAnim(el) {
  stopAtomAnim();
  const canvas = els.atomCanvas;
  const ctx = canvas.getContext('2d');
  const shells = el.shells;
  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const maxR = Math.min(w, h) * 0.42;
  const radii = shells.map((_, i) => ((i + 1) / shells.length) * maxR);
  const speeds = shells.map((_, i) => 0.4 + i * 0.25);
  const t0 = performance.now();

  const draw = (now) => {
    const t = (now - t0) / 1000;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,200,120,0.9)';
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(200,220,255,0.5)';
    for (let i = 0; i < 6; i++) {
      const a = (t * 2 + i) * 1.1;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 5, cy + Math.sin(a) * 5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    shells.forEach((n, si) => {
      const r = radii[si];
      ctx.strokeStyle = 'rgba(120,180,255,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      for (let e = 0; e < n; e++) {
        const ang = t * speeds[si] + (e / n) * Math.PI * 2;
        const ex = cx + Math.cos(ang) * r;
        const ey = cy + Math.sin(ang) * r;
        const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, 8);
        g.addColorStop(0, '#e3f2fd');
        g.addColorStop(1, 'rgba(79,195,247,0.2)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ex, ey, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    atomAnim = requestAnimationFrame(draw);
  };
  atomAnim = requestAnimationFrame(draw);
}

function stopAtomAnim() {
  if (atomAnim) cancelAnimationFrame(atomAnim);
  atomAnim = null;
}

function updateCompareUI() {
  els.comparePanel.classList.toggle('visible', state.compareOn);
  els.compareA.textContent = state.compareA
    ? `A: ${state.compareA.symbol} ${state.compareA.nameZh}`
    : '元素 A：点击格子选择';
  els.compareB.textContent = state.compareB
    ? `B: ${state.compareB.symbol} ${state.compareB.nameZh}`
    : '元素 B：点击格子选择';
}

function renderCompareBars() {
  if (!state.compareA || !state.compareB) return;
  const c = buildComparison(state.compareA, state.compareB);
  els.compareBars.innerHTML = Object.values(c.bars)
    .map(
      (b) => `
    <div class="bar-row">
      <span>${b.label}</span>
      <div class="bar-track"><div class="bar-fill-a" style="width:${(b.ratioA * 100).toFixed(1)}%"></div></div>
      <div class="bar-track"><div class="bar-fill-b" style="width:${(b.ratioB * 100).toFixed(1)}%"></div></div>
    </div>`
    )
    .join('');
}

function bind() {
  els.search.addEventListener('input', () => {
    state.search = els.search.value;
    refreshTiles();
  });
  els.temp.addEventListener('input', () => {
    state.tempK = Number(els.temp.value);
    refreshTiles();
    if (state.selectedZ) {
      const el = getElementByZ(state.selectedZ);
      const phase = phaseAtTemperature(el, state.tempK);
      const dd = els.drawerFacts.querySelector('dd:nth-of-type(7)');
      if (dd) dd.textContent = phaseLabel(phase);
    }
  });
  document.getElementById('drawer-close').addEventListener('click', closeDrawer);
  els.backdrop.addEventListener('click', closeDrawer);
  document.getElementById('compare-toggle').addEventListener('click', () => {
    state.compareOn = !state.compareOn;
    document.getElementById('compare-toggle').classList.toggle('active', state.compareOn);
    updateCompareUI();
    if (state.compareA && state.compareB) renderCompareBars();
  });
}

function init() {
  initModes();
  initLegend();
  buildGrid();
  bind();
  els.tempReadout.textContent = fmtTemp(state.tempK);
  refreshTiles();
}

init();