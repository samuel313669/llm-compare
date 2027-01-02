import { createEngine, stepEngine, pickFocus } from './engine.js';
import { createMantleField } from './mantle.js';
import { drawMap } from './map-viz.js';
import { drawSection } from './section-viz.js';
import { drawSeismograph } from './seismo.js';
import { bindUI, collectElements } from './ui.js';
import { unprojectMap } from './math.js';

const engine = createEngine();
const els = collectElements();

function resizeCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(320, Math.floor(rect.width * dpr));
  const h = Math.max(120, Math.floor((rect.height || canvas.height) * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return { w: canvas.width, h: canvas.height };
}

function redraw() {
  const map = resizeCanvas(els.mapCanvas);
  const sec = resizeCanvas(els.sectionCanvas);
  const seis = resizeCanvas(els.seismoCanvas);
  if (!engine.mantleField || engine.mantleField.w !== sec.w || engine.mantleField.h !== sec.h) {
    engine.mantleField = createMantleField(sec.w, sec.h);
  }
  const mctx = els.mapCanvas.getContext('2d');
  const sctx = els.sectionCanvas.getContext('2d');
  const zctx = els.seismoCanvas.getContext('2d');
  drawMap(mctx, engine, map.w, map.h);
  drawSection(sctx, engine, engine.mantleField, sec.w, sec.h);
  drawSeismograph(zctx, engine.seismo, seis.w, seis.h);
}

const ui = bindUI(engine, els, redraw);
ui.syncAge();

els.mapCanvas.addEventListener('click', (ev) => {
  const rect = els.mapCanvas.getBoundingClientRect();
  const x = ((ev.clientX - rect.left) / rect.width) * els.mapCanvas.width;
  const y = ((ev.clientY - rect.top) / rect.height) * els.mapCanvas.height;
  const { lon, lat } = unprojectMap(x, y, els.mapCanvas.width, els.mapCanvas.height);
  pickFocus(engine, lon, lat);
  els.boundaryMode.value = engine.boundary.mode;
  redraw();
});

els.sectionCanvas.addEventListener('click', () => {
  engine.ruptureQueued = true;
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  stepEngine(engine, dt);
  redraw();
  ui.updateKpi();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__TECTONIC_SIM__ = {
  getState() {
    return {
      ageMa: engine.ageMa,
      playing: engine.playing,
      speed: engine.speed,
      boundaryMode: engine.boundary.mode,
      focus: { ...engine.focus },
      stress: engine.boundary.stress,
      waveCount: engine.boundary.waves.length,
      stripeCount: engine.boundary.stripes.length,
      cumulativeEnergyJ: engine.boundary.cumulativeEnergyJ,
      layers: { ...engine.layers },
      kpi: engine.seismo.lastMeta,
      landCount: engine.lands.length,
    };
  },
  setAge(ma) {
    engine.ageMa = ma;
    els.sliderAge.value = String(ma);
    ui.syncAge();
  },
  loadPreset(id) {
    document.querySelector(`[data-preset="${id}"]`)?.click();
  },
  triggerRupture() {
    engine.ruptureQueued = true;
  },
};