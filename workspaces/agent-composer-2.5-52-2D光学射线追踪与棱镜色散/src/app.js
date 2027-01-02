import { createElement, createLightSource, PRESETS } from './elements.js';
import { traceScene } from './tracer.js';
import { rgbToCss } from './dispersion.js';
import { sub, len } from './geom.js';

const canvas = document.getElementById('lab');
const ctx = canvas.getContext('2d');
const hudBounces = document.getElementById('hud-bounces');
const hudFormula = document.getElementById('hud-formula');

let W = 0;
let H = 0;
let dpr = 1;

let lightMode = 'white';
let showAnnotations = false;
let scene = PRESETS.newton.fn();
let selectedId = null;
let selectedLightId = null;
let dragState = null;

const ROT_HANDLE_DIST = 52;

function resize() {
  dpr = window.devicePixelRatio || 1;
  const rect = canvas.parentElement.getBoundingClientRect();
  W = rect.width;
  H = rect.height;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawGrid() {
  ctx.save();
  ctx.fillStyle = '#050508';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(60, 80, 100, 0.22)';
  ctx.lineWidth = 1;
  const step = 40;
  for (let x = 0; x < W; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y < H; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawElement(el) {
  ctx.save();
  ctx.translate(el.x, el.y);
  ctx.rotate(el.angle);
  const sel = el.id === selectedId;
  ctx.lineWidth = sel ? 2.5 : 1.2;

  switch (el.type) {
    case 'plane-mirror':
      ctx.strokeStyle = sel ? '#9ecbff' : '#6a7f99';
      ctx.beginPath();
      ctx.moveTo(0, -el.length / 2);
      ctx.lineTo(0, el.length / 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(160,200,255,0.25)';
      ctx.fillRect(-3, -el.length / 2, 6, el.length);
      break;
    case 'concave-mirror':
    case 'convex-mirror':
      ctx.strokeStyle = sel ? '#b8d4ff' : '#7a8da5';
      ctx.beginPath();
      ctx.arc(0, 0, el.radius * 0.35, -el.arcAngle / 2, el.arcAngle / 2);
      ctx.stroke();
      break;
    case 'convex-lens':
    case 'concave-lens':
      ctx.fillStyle = 'rgba(120, 180, 255, 0.15)';
      ctx.strokeStyle = sel ? '#a0d4ff' : '#5f8fb8';
      ctx.beginPath();
      ctx.rect(-el.width / 2, -el.height / 2, el.width, el.height);
      ctx.fill();
      ctx.stroke();
      break;
    case 'prism': {
      const h = (el.size * Math.sqrt(3)) / 2;
      ctx.fillStyle = 'rgba(100, 160, 220, 0.2)';
      ctx.strokeStyle = sel ? '#9fd0ff' : '#5a88b0';
      ctx.beginPath();
      ctx.moveTo(0, -h / 2);
      ctx.lineTo(-el.size / 2, h / 2);
      ctx.lineTo(el.size / 2, h / 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'glass-block':
      ctx.fillStyle = 'rgba(90, 150, 210, 0.18)';
      ctx.strokeStyle = sel ? '#9ec9f5' : '#5a82aa';
      ctx.strokeRect(-el.width / 2, -el.height / 2, el.width, el.height);
      ctx.fillRect(-el.width / 2, -el.height / 2, el.width, el.height);
      break;
    case 'absorber':
      ctx.fillStyle = '#1a1a22';
      ctx.strokeStyle = sel ? '#ff8877' : '#553333';
      ctx.fillRect(-6, -el.length / 2, 12, el.length);
      ctx.strokeRect(-6, -el.length / 2, 12, el.length);
      break;
    default:
      break;
  }
  ctx.restore();

  if (sel) drawRotationHandle(el);
}

function drawRotationHandle(el) {
  const hx = el.x + Math.cos(el.angle - Math.PI / 2) * ROT_HANDLE_DIST;
  const hy = el.y + Math.sin(el.angle - Math.PI / 2) * ROT_HANDLE_DIST;
  ctx.save();
  ctx.strokeStyle = 'rgba(160, 220, 255, 0.5)';
  ctx.beginPath();
  ctx.moveTo(el.x, el.y);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  ctx.fillStyle = '#56c8ff';
  ctx.beginPath();
  ctx.arc(hx, hy, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLights() {
  for (const L of scene.lights) {
    ctx.save();
    ctx.fillStyle = L.color ? rgbToCss(L.color, 0.9) : '#fff';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(L.x, L.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawRays(result) {
  const useScreen = scene.lights.length > 1 || lightMode === 'white';
  ctx.save();
  ctx.globalCompositeOperation = useScreen ? 'screen' : 'lighter';
  ctx.lineCap = 'round';

  for (const seg of result.segments) {
    const alpha = Math.min(1, seg.intensity);
    ctx.strokeStyle = rgbToCss(seg.color, alpha);
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 8 * alpha;
    ctx.lineWidth = lightMode === 'white' ? 1.4 : 2.2;
    ctx.beginPath();
    ctx.moveTo(seg.a.x, seg.a.y);
    ctx.lineTo(seg.b.x, seg.b.y);
    ctx.stroke();
  }
  ctx.restore();

  if (showAnnotations) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(200,230,255,0.85)';
    ctx.font = '11px Consolas, monospace';
    for (const ann of result.annotations.slice(0, 40)) {
      const p = ann.point;
      ctx.strokeStyle = 'rgba(255, 220, 120, 0.7)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + ann.normal.x * 24, p.y + ann.normal.y * 24);
      ctx.stroke();
      ctx.fillText(ann.kind === 'tir' ? 'TIR' : 'n1→n2', p.x + 4, p.y - 4);
    }
    ctx.restore();
  }
}

function render() {
  drawGrid();
  for (const el of scene.elements) drawElement(el);
  drawLights();
  const traced = traceScene(scene.lights, scene.elements, lightMode, {
    maxTrace: Math.max(W, H) * 2,
    collectAnnotations: showAnnotations,
  });
  drawRays(traced);
  hudBounces.textContent = String(traced.bounceCount);
}

function clientToCanvas(ex, ey) {
  const r = canvas.getBoundingClientRect();
  return { x: ex - r.left, y: ey - r.top };
}

function hitTestElement(x, y) {
  for (let i = scene.elements.length - 1; i >= 0; i--) {
    const el = scene.elements[i];
    if (len(sub({ x, y }, { x: el.x, y: el.y })) < 40) return el;
  }
  return null;
}

function hitTestLight(x, y) {
  for (let i = scene.lights.length - 1; i >= 0; i--) {
    const L = scene.lights[i];
    if (len(sub({ x, y }, { x: L.x, y: L.y })) < 16) return L;
  }
  return null;
}

function hitRotationHandle(x, y, el) {
  const hx = el.x + Math.cos(el.angle - Math.PI / 2) * ROT_HANDLE_DIST;
  const hy = el.y + Math.sin(el.angle - Math.PI / 2) * ROT_HANDLE_DIST;
  return len(sub({ x, y }, { x: hx, y: hy })) < 12;
}

canvas.addEventListener('mousedown', (e) => {
  const p = clientToCanvas(e.clientX, e.clientY);
  if (selectedId) {
    const el = scene.elements.find((x) => x.id === selectedId);
    if (el && hitRotationHandle(p.x, p.y, el)) {
      dragState = { mode: 'rotate', el, cx: el.x, cy: el.y };
      return;
    }
  }
  const el = hitTestElement(p.x, p.y);
  if (el) {
    selectedId = el.id;
    selectedLightId = null;
    dragState = { mode: 'move', el, dx: p.x - el.x, dy: p.y - el.y };
    render();
    return;
  }
  const light = hitTestLight(p.x, p.y);
  if (light) {
    selectedLightId = light.id;
    selectedId = null;
    dragState = { mode: 'move-light', light, dx: p.x - light.x, dy: p.y - light.y };
    render();
    return;
  }
  selectedId = null;
  selectedLightId = null;
  render();
});

canvas.addEventListener('mousemove', (e) => {
  if (!dragState) return;
  const p = clientToCanvas(e.clientX, e.clientY);
  if (dragState.mode === 'move') {
    dragState.el.x = p.x - dragState.dx;
    dragState.el.y = p.y - dragState.dy;
  } else if (dragState.mode === 'move-light') {
    dragState.light.x = p.x - dragState.dx;
    dragState.light.y = p.y - dragState.dy;
  } else if (dragState.mode === 'rotate') {
    const ang = Math.atan2(p.y - dragState.cy, p.x - dragState.cx);
    dragState.el.angle = ang + Math.PI / 2;
  }
  render();
});

canvas.addEventListener('mouseup', () => {
  dragState = null;
});
canvas.addEventListener('mouseleave', () => {
  dragState = null;
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const p = clientToCanvas(e.clientX, e.clientY);
  const el = hitTestElement(p.x, p.y);
  if (el) {
    scene.elements = scene.elements.filter((x) => x.id !== el.id);
    if (selectedId === el.id) selectedId = null;
    render();
  }
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Delete' && selectedId) {
    scene.elements = scene.elements.filter((x) => x.id !== selectedId);
    selectedId = null;
    render();
  }
});

function loadPreset(key) {
  const preset = PRESETS[key];
  if (!preset) return;
  scene = preset.fn();
  lightMode = scene.lightMode || 'mono';
  document.querySelectorAll('[data-light-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lightMode === lightMode);
  });
  selectedId = null;
  render();
}

function bindUI() {
  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => loadPreset(btn.dataset.preset));
  });

  document.querySelectorAll('[data-light-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      lightMode = btn.dataset.lightMode;
      document.querySelectorAll('[data-light-mode]').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      render();
    });
  });

  document.getElementById('toggle-annotations').addEventListener('click', (e) => {
    showAnnotations = !showAnnotations;
    e.currentTarget.classList.toggle('active', showAnnotations);
    render();
  });

  document.querySelectorAll('[data-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.add;
      const el = createElement(type, W * 0.55, H * 0.5, { angle: Math.PI / 2 });
      scene.elements.push(el);
      selectedId = el.id;
      render();
    });
  });

  document.querySelectorAll('[data-light]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.light;
      const opts =
        kind === 'parallel'
          ? { count: 5, span: 70, color: [90, 200, 255] }
          : kind === 'point'
            ? { rays: 32, spread: Math.PI / 2, color: [255, 230, 200] }
            : { color: [255, 70, 70] };
      scene.lights.push(createLightSource(kind, W * 0.2, H * 0.45, { angle: 0, ...opts }));
      render();
    });
  });

  document.getElementById('n-glass').addEventListener('input', (e) => {
    const n = parseFloat(e.target.value);
    document.getElementById('n-glass-val').textContent = n.toFixed(2);
    for (const el of scene.elements) {
      if (el.type === 'glass-block' || el.type === 'prism') el.n = n;
      if (el.type === 'convex-lens' || el.type === 'concave-lens') el.n = n;
    }
    render();
  });
}

window.addEventListener('resize', () => {
  resize();
  render();
});

resize();
bindUI();
loadPreset('newton');
