import { PRESETS } from './presets.js';
import {
  setAge,
  setBoundaryMode,
  applyPreset,
  erupt,
  addHotspot,
  queueRupture,
  kpi,
} from './engine.js';

export function bindUI(engine, els, redraw) {
  const syncAge = () => {
    const v = parseFloat(els.sliderAge.value);
    setAge(engine, v);
    els.labelAge.textContent = `${v.toFixed(1)} Ma`;
    els.kpiAge.textContent = `${v.toFixed(1)} Ma`;
    document.querySelectorAll('.era-bookmarks button').forEach((btn) => {
      btn.classList.toggle('active', Math.abs(parseFloat(btn.dataset.age) - v) < 0.6);
    });
    redraw();
  };

  els.sliderAge.addEventListener('input', () => {
    engine.playing = false;
    els.btnPlay.textContent = '播放';
    els.btnPlay.setAttribute('aria-pressed', 'false');
    syncAge();
  });

  document.querySelectorAll('.era-bookmarks button').forEach((btn) => {
    btn.addEventListener('click', () => {
      els.sliderAge.value = btn.dataset.age;
      syncAge();
    });
  });

  els.btnPlay.addEventListener('click', () => {
    engine.playing = !engine.playing;
    els.btnPlay.textContent = engine.playing ? '暂停' : '播放';
    els.btnPlay.setAttribute('aria-pressed', engine.playing ? 'true' : 'false');
  });

  els.speed.addEventListener('change', () => {
    engine.speed = parseFloat(els.speed.value);
  });

  els.boundaryMode.addEventListener('change', () => {
    setBoundaryMode(engine, els.boundaryMode.value);
    redraw();
  });

  const bindRange = (input, out, key, fmt = (v) => v.toFixed(2)) => {
    input.addEventListener('input', () => {
      const v = parseFloat(input.value);
      engine[key] = v;
      out.textContent = fmt(v);
      redraw();
    });
  };
  bindRange(els.driftRate, els.driftRateVal, 'driftRate');
  bindRange(els.mantlePower, els.mantlePowerVal, 'mantlePower');
  bindRange(els.friction, els.frictionVal, 'friction', (v) => v.toFixed(2));

  els.geomagEnable.addEventListener('change', () => {
    engine.geomagOn = els.geomagEnable.checked;
    engine.layers.geomag = els.geomagEnable.checked;
    redraw();
  });

  els.btnErupt.addEventListener('click', () => {
    erupt(engine);
    redraw();
  });
  els.btnHotspot.addEventListener('click', () => addHotspot(engine));
  els.btnRupture.addEventListener('click', () => queueRupture(engine));

  els.stationX.addEventListener('input', () => {
    engine.seismo.stationFrac = parseFloat(els.stationX.value) / 100;
  });

  const layerMap = {
    'layer-vectors': 'vectors',
    'layer-geomag': 'geomag',
    'layer-heatflow': 'heatflow',
    'layer-isotherms': 'isotherms',
    'layer-quakes': 'quakes',
  };
  for (const [id, key] of Object.entries(layerMap)) {
    const el = document.getElementById(id);
    el.addEventListener('change', () => {
      engine.layers[key] = el.checked;
      redraw();
    });
  }

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = PRESETS[btn.dataset.preset];
      applyPreset(engine, p);
      els.sliderAge.value = String(p.ageMa);
      els.boundaryMode.value = p.mode;
      els.driftRate.value = String(p.drift);
      els.mantlePower.value = String(p.mantle);
      els.friction.value = String(p.friction);
      els.driftRateVal.textContent = p.drift.toFixed(2);
      els.mantlePowerVal.textContent = p.mantle.toFixed(2);
      els.frictionVal.textContent = p.friction.toFixed(2);
      els.labelAge.textContent = `${p.ageMa.toFixed(1)} Ma`;
      engine.playing = p.ageMa > 0;
      els.btnPlay.textContent = engine.playing ? '暂停' : '播放';
      redraw();
    });
  });

  els.btnAudio.addEventListener('click', () => {
    engine.audioOn = !engine.audioOn;
    els.btnAudio.textContent = engine.audioOn ? '音效开' : '音效';
    els.btnAudio.classList.toggle('accent-btn', engine.audioOn);
  });

  return {
    syncAge,
    updateKpi: () => {
      const m = kpi(engine);
      els.kpiAge.textContent = `${m.ageMa.toFixed(1)} Ma`;
      els.kpiLandSea.textContent = m.landSea;
      els.kpiPeak.textContent = m.peak;
      els.kpiSpread.textContent = m.spread;
      els.kpiEnergy.textContent = m.energy;
      els.kpiEvent.textContent = m.event;
      els.sectionSubtitle.textContent = `焦点：${engine.focus.label}`;
      const meta = engine.seismo.lastMeta;
      if (meta) {
        els.seismoMetrics.textContent = `Mw ${meta.ml.toFixed(1)} · 深度 ${meta.depthKm.toFixed(0)} km · Δ(S-P) ${meta.sp.toFixed(1)} s · 震中距 ${meta.distKm.toFixed(0)} km`;
      }
    },
  };
}

export function collectElements() {
  return {
    sliderAge: document.getElementById('slider-age'),
    labelAge: document.getElementById('label-age'),
    btnPlay: document.getElementById('btn-play'),
    speed: document.getElementById('speed'),
    boundaryMode: document.getElementById('boundary-mode'),
    driftRate: document.getElementById('drift-rate'),
    driftRateVal: document.getElementById('drift-rate-val'),
    mantlePower: document.getElementById('mantle-power'),
    mantlePowerVal: document.getElementById('mantle-power-val'),
    friction: document.getElementById('friction'),
    frictionVal: document.getElementById('friction-val'),
    geomagEnable: document.getElementById('geomag-enable'),
    btnErupt: document.getElementById('btn-erupt'),
    btnHotspot: document.getElementById('btn-hotspot'),
    btnRupture: document.getElementById('btn-rupture'),
    stationX: document.getElementById('station-x'),
    btnAudio: document.getElementById('btn-audio'),
    kpiAge: document.getElementById('kpi-age'),
    kpiLandSea: document.getElementById('kpi-land-sea'),
    kpiPeak: document.getElementById('kpi-peak'),
    kpiSpread: document.getElementById('kpi-spread'),
    kpiEnergy: document.getElementById('kpi-energy'),
    kpiEvent: document.getElementById('kpi-event'),
    sectionSubtitle: document.getElementById('section-subtitle'),
    seismoMetrics: document.getElementById('seismo-metrics'),
    mapCanvas: document.getElementById('map-canvas'),
    sectionCanvas: document.getElementById('section-canvas'),
    seismoCanvas: document.getElementById('seismo-canvas'),
  };
}