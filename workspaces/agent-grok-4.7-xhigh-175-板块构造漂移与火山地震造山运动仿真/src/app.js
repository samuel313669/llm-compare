(function (root) {
  const TS = (root.TectonicSim = root.TectonicSim || {});
  const M = TS.math;

  const PRESETS = {
    pangaea: {
      ageMa: 250,
      mode: 'divergent',
      focus: { id: 'pangaea-rift', label: '盘古裂解初始裂谷', kind: 'boundary' },
      playing: true,
    },
    himalaya: {
      ageMa: 40,
      mode: 'convergent-continent',
      focus: { id: 'himalaya', label: '喜马拉雅汇聚带', kind: 'boundary' },
      playing: true,
    },
    atlantic: {
      ageMa: 80,
      mode: 'divergent',
      focus: { id: 'atlantic-ridge', label: '大西洋洋中脊', kind: 'boundary' },
      playing: true,
    },
    'san-andreas': {
      ageMa: 0,
      mode: 'transform',
      focus: { id: 'san-andreas', label: '圣安德烈斯转换断层', kind: 'boundary' },
      playing: false,
    },
    'pacific-ring': {
      ageMa: 0,
      mode: 'convergent-ocean-continent',
      focus: { id: 'pacific-sub', label: '环太平洋俯冲火山弧', kind: 'boundary' },
      playing: true,
    },
  };

  function $(id) {
    return document.getElementById(id);
  }

  function createSim() {
    const mantle = TS.mantle.createMantle();
    const boundary = TS.boundary.createBoundary('convergent-ocean-continent');
    TS.boundary.seedBenioff(boundary);
    const seismo = TS.seismo.createSeismo();
    const audio = TS.audio.createAudio();
    return {
      ageMa: 100,
      playing: true,
      speed: 1,
      driftRate: 1,
      mantlePower: 1,
      friction: 0.62,
      geomag: true,
      wallTime: 0,
      sectionCam: 0,
      draggingSection: false,
      lastDragX: 0,
      lands: [],
      boundaries: [],
      vectors: [],
      quakes: [],
      landCount: 7,
      focus: { id: 'pacific-sub', label: '环太平洋俯冲火山弧', kind: 'boundary' },
      layers: {
        vectors: true,
        geomag: true,
        heatflow: true,
        isotherms: true,
        quakes: true,
      },
      mantle,
      boundary,
      seismo,
      audio,
      cumulativeEnergyJ: 0,
      lastEvent: null,
      autoQuake: 2.4,
      kpi: {},
    };
  }

  const sim = createSim();

  function refreshGeo() {
    sim.lands = TS.geo.landsAt(sim.ageMa);
    sim.boundaries = TS.geo.boundariesAt(sim.ageMa);
    sim.vectors = TS.geo.motionVectors(sim.ageMa);
    sim.quakes = TS.geo.historicalQuakes(sim.ageMa, sim.lands);
    sim.landCount = sim.lands.length;
  }

  function applyMode(mode) {
    TS.boundary.setMode(sim.boundary, mode);
    const plumeX = mode === 'divergent' ? 0.5 : mode === 'transform' ? 0.5 : 0.66;
    sim.mantle.plumeX = plumeX;
    document.querySelectorAll('#boundary-modes [data-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-mode') === mode);
    });
    const sub = $('section-subtitle');
    if (sub) sub.textContent = '焦点：' + sim.focus.label;
  }

  function setAge(age) {
    sim.ageMa = M.clamp(age, 0, 250);
    refreshGeo();
    syncTimeUi();
  }

  function setPlaying(on) {
    sim.playing = !!on;
    const btn = $('btn-play');
    if (btn) {
      btn.textContent = sim.playing ? '暂停' : '播放';
      btn.setAttribute('aria-pressed', sim.playing ? 'true' : 'false');
    }
  }

  function loadPreset(id) {
    const p = PRESETS[id];
    if (!p) return;
    sim.focus = Object.assign({}, p.focus);
    setAge(p.ageMa);
    applyMode(p.mode);
    setPlaying(p.playing);
    if (id === 'pacific-ring' || id === 'himalaya') TS.boundary.triggerEruption(sim.boundary);
    if (id === 'san-andreas') triggerRupture();
    if (id === 'atlantic') {
      sim.boundary.stripes = [];
      for (let i = 0; i < 20; i++) {
        sim.boundary.stripes.push({
          age: i * 0.2,
          polarity: TS.boundary.polarityAt(i * 0.2, sim.geomag),
          width: 1,
        });
      }
    }
    highlightBookmark(p.ageMa);
  }

  function highlightBookmark(age) {
    document.querySelectorAll('.era-bookmarks [data-age]').forEach((btn) => {
      btn.classList.toggle('active', Math.abs(Number(btn.getAttribute('data-age')) - age) < 0.6);
    });
  }

  function triggerRupture() {
    if (sim.boundary.mode !== 'transform') applyMode('transform');
    const ev = TS.boundary.forceRupture(sim.boundary);
    const rec = TS.seismo.trigger(sim.seismo, ev);
    sim.cumulativeEnergyJ += rec.energyJ;
    sim.lastEvent = rec;
    TS.audio.rupture(sim.audio, ev.mw);
    return rec;
  }

  function triggerEruption() {
    if (sim.boundary.mode.indexOf('convergent') !== 0) applyMode('convergent-ocean-continent');
    TS.boundary.triggerEruption(sim.boundary);
  }

  function injectHotspot() {
    sim.mantle.hotspotPulse = 1;
    sim.mantle.plumeOn = true;
    sim.layers.heatflow = true;
    const box = $('layer-heatflow');
    if (box) box.checked = true;
  }

  function computeKpi() {
    const ls = TS.geo.landSeaRatio(sim.ageMa);
    const peak = sim.boundary.mode === 'convergent-continent' ? sim.boundary.elevation : Math.max(1800, sim.boundary.elevation);
    const spread = sim.boundary.mode === 'divergent' ? sim.boundary.halfRate * 2 : 2.4 + sim.driftRate * 1.1;
    sim.kpi = {
      landSea: ls.ratio,
      landFrac: ls.landFrac,
      peakElev: peak,
      spreadRate: spread,
      energyJ: sim.cumulativeEnergyJ,
      event: TS.geo.eraNote(sim.ageMa),
      ml: sim.seismo.last ? sim.seismo.last.ml : 0,
      mw: sim.seismo.last ? sim.seismo.last.mw : 0,
      sp: sim.seismo.last && sim.seismo.last.sp != null ? sim.seismo.last.sp : 0,
      epiKm: sim.seismo.last && sim.seismo.last.epiKm != null ? sim.seismo.last.epiKm : 0,
      depthKm: sim.seismo.last ? sim.seismo.last.depthKm : 0,
    };
  }

  function formatEnergy(j) {
    if (j <= 0) return '0 J';
    const exp = Math.floor(Math.log10(j));
    return (j / Math.pow(10, exp)).toFixed(2) + 'e' + exp + ' J';
  }

  function syncTimeUi() {
    const slider = $('slider-age');
    const label = $('label-age');
    if (slider) slider.value = String(sim.ageMa);
    if (label) label.textContent = sim.ageMa.toFixed(1) + ' Ma';
    const kpiAge = $('kpi-age');
    if (kpiAge) kpiAge.textContent = sim.ageMa.toFixed(1) + ' Ma';
    const mapSub = $('map-subtitle');
    if (mapSub) mapSub.textContent = '准等距圆柱投影 · ' + TS.geo.eraNote(sim.ageMa);
  }

  function syncKpiUi() {
    computeKpi();
    const ls = $('kpi-land-sea');
    if (ls) ls.textContent = sim.kpi.landSea.toFixed(2) + ' : 1';
    const peak = $('kpi-peak');
    if (peak) peak.textContent = Math.round(sim.kpi.peakElev) + ' m';
    const spread = $('kpi-spread');
    if (spread) spread.textContent = sim.kpi.spreadRate.toFixed(1) + ' cm/yr';
    const energy = $('kpi-energy');
    if (energy) energy.textContent = formatEnergy(sim.kpi.energyJ);
    const event = $('kpi-event');
    if (event) event.textContent = sim.kpi.event;
    const metrics = $('seismo-metrics');
    if (metrics) {
      const last = sim.seismo.last;
      if (!last) metrics.textContent = '待命 · 等待初至波';
      else {
        const sp = last.sp != null ? last.sp.toFixed(2) + ' s' : '传播中';
        const epi = last.epiKm != null ? last.epiKm.toFixed(0) + ' km' : '—';
        metrics.textContent =
          'Mw ' + last.mw.toFixed(2) +
          ' · ML ' + last.ml.toFixed(2) +
          ' · 深度 ' + last.depthKm.toFixed(0) + ' km' +
          ' · S-P ' + sp +
          ' · 震中距 ' + epi +
          ' · E ' + formatEnergy(last.energyJ);
      }
    }
  }

  function step(dt) {
    sim.wallTime += dt;
    if (sim.playing) {
      sim.ageMa -= dt * sim.speed * sim.driftRate * 1.15;
      if (sim.ageMa <= 0) {
        sim.ageMa = 0;
        sim.playing = false;
        setPlaying(false);
      }
      refreshGeo();
      highlightBookmark(-1);
    }

    const extras = {
      plumeX: sim.mantle.plumeX,
      plumeOn: true,
      ridgeX: sim.boundary.mode === 'divergent' ? 0.5 : 0.62,
      slab: sim.boundary.mode.indexOf('convergent') === 0 ? { x0: 0.48, dip: 0.38 } : null,
    };
    TS.mantle.stepMantle(sim.mantle, dt, sim.mantlePower, extras);
    TS.boundary.stepBoundary(sim.boundary, dt, {
      driftRate: sim.driftRate,
      friction: sim.friction,
      geomag: sim.geomag,
    });

    if (sim.boundary.mode === 'transform' && !sim.boundary.locked && sim.boundary.ruptureFlash > 0.92 && !sim._ruptureLatch) {
      sim._ruptureLatch = true;
      const ev = {
        mw: M.clamp(5.4 + sim.boundary.slip * 1.8, 5, 8.2),
        depthKm: 10,
        x: 0.5,
        z: 0.06,
      };
      const rec = TS.seismo.trigger(sim.seismo, ev);
      sim.cumulativeEnergyJ += rec.energyJ;
      TS.audio.rupture(sim.audio, ev.mw);
    }
    if (sim.boundary.locked) sim._ruptureLatch = false;

    sim.autoQuake -= dt;
    if (sim.autoQuake <= 0) {
      sim.autoQuake = 3.6 + Math.random() * 1.4;
      if (sim.boundary.mode !== 'transform') {
        const ev = {
          mw: 5.2 + Math.random() * 1.3,
          depthKm: sim.boundary.mode.indexOf('convergent') === 0 ? 40 + Math.random() * 180 : 12,
          x: sim.boundary.mode === 'divergent' ? 0.5 : 0.52,
          z: 0.08,
        };
        const rec = TS.seismo.trigger(sim.seismo, ev);
        sim.cumulativeEnergyJ += rec.energyJ;
      }
    }

    TS.seismo.stepSeismo(sim.seismo, dt);
    syncTimeUi();
    syncKpiUi();
  }

  function draw() {
    TS.renderMap.renderMap($('map-canvas'), sim);
    TS.renderSection.renderSection($('section-canvas'), sim);
    TS.renderSeismo.renderSeismo($('seismo-canvas'), sim);
  }

  let lastTs = 0;
  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    step(dt);
    draw();
    root.requestAnimationFrame(loop);
  }

  function canvasPos(canvas, ev) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - r.left) / r.width) * canvas.width,
      y: ((ev.clientY - r.top) / r.height) * canvas.height,
    };
  }

  function bindUi() {
    $('slider-age').addEventListener('input', (e) => {
      setPlaying(false);
      setAge(Number(e.target.value));
    });
    $('btn-play').addEventListener('click', () => setPlaying(!sim.playing));
    $('speed').addEventListener('change', (e) => {
      sim.speed = Number(e.target.value);
    });
    document.querySelectorAll('.era-bookmarks [data-age]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const age = Number(btn.getAttribute('data-age'));
        setAge(age);
        highlightBookmark(age);
      });
    });
    document.querySelectorAll('#boundary-modes [data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyMode(btn.getAttribute('data-mode'));
      });
    });
    document.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => loadPreset(btn.getAttribute('data-preset')));
    });
    $('drift-rate').addEventListener('input', (e) => {
      sim.driftRate = Number(e.target.value);
      $('drift-rate-val').textContent = sim.driftRate.toFixed(2) + '×';
    });
    $('mantle-power').addEventListener('input', (e) => {
      sim.mantlePower = Number(e.target.value);
      $('mantle-power-val').textContent = sim.mantlePower.toFixed(2) + '×';
    });
    $('friction').addEventListener('input', (e) => {
      sim.friction = Number(e.target.value);
      $('friction-val').textContent = sim.friction.toFixed(2);
    });
    $('geomag-enable').addEventListener('change', (e) => {
      sim.geomag = e.target.checked;
    });
    $('layer-vectors').addEventListener('change', (e) => { sim.layers.vectors = e.target.checked; });
    $('layer-geomag').addEventListener('change', (e) => { sim.layers.geomag = e.target.checked; });
    $('layer-heatflow').addEventListener('change', (e) => { sim.layers.heatflow = e.target.checked; });
    $('layer-isotherms').addEventListener('change', (e) => { sim.layers.isotherms = e.target.checked; });
    $('layer-quakes').addEventListener('change', (e) => { sim.layers.quakes = e.target.checked; });
    $('btn-erupt').addEventListener('click', triggerEruption);
    $('btn-hotspot').addEventListener('click', injectHotspot);
    $('btn-rupture').addEventListener('click', triggerRupture);
    $('btn-audio').addEventListener('click', () => {
      TS.audio.setEnabled(sim.audio, !sim.audio.enabled);
      $('btn-audio').textContent = sim.audio.enabled ? '音效开' : '音效关';
    });
    $('station-x').addEventListener('input', (e) => {
      TS.seismo.setStation(sim.seismo, Number(e.target.value) / 100);
    });

    const map = $('map-canvas');
    map.addEventListener('click', (ev) => {
      const p = canvasPos(map, ev);
      const ll = TS.geo.unproject(p.x, p.y, map.width, map.height);
      const hit = TS.geo.hitTest(ll[0], ll[1], sim.ageMa);
      sim.focus = { id: hit.id, label: hit.label, kind: hit.kind };
      if (hit.mode) applyMode(hit.mode);
      else $('section-subtitle').textContent = '焦点：' + hit.label;
    });

    const section = $('section-canvas');
    section.addEventListener('pointerdown', (ev) => {
      sim.draggingSection = true;
      sim.lastDragX = ev.clientX;
      section.setPointerCapture(ev.pointerId);
    });
    section.addEventListener('pointermove', (ev) => {
      if (!sim.draggingSection) return;
      const dx = ev.clientX - sim.lastDragX;
      sim.lastDragX = ev.clientX;
      sim.sectionCam = M.clamp(sim.sectionCam - dx / 800, -0.08, 0.08);
    });
    section.addEventListener('pointerup', () => { sim.draggingSection = false; });
    section.addEventListener('click', (ev) => {
      const p = canvasPos(section, ev);
      const x = sim.sectionCam + p.x / section.width;
      const sky = (TS.renderSection && TS.renderSection.SKY) || 0.14;
      const z = M.clamp((p.y / section.height - sky) / (1 - sky), 0, 1);
      const layer = TS.mantle.layerAt(z, sim.boundary.mode === 'convergent-continent' ? 'continent' : 'ocean');
      sim.focus = { id: layer.id, label: layer.name + ' · ' + layer.depthKm.toFixed(0) + ' km', kind: 'layer' };
      $('section-subtitle').textContent = '焦点：' + sim.focus.label;
      if (layer.id === 'asth' || layer.id === 'um') sim.mantle.hotspotPulse = 0.8;
      if (layer.id === 'oc' || layer.id === 'cc' || layer.id === 'lith') {
        const rec = TS.seismo.trigger(sim.seismo, { mw: 4.9, depthKm: layer.depthKm, x, z });
        sim.cumulativeEnergyJ += rec.energyJ;
      }
      if (z < 0.12 && sim.boundary.mode.indexOf('convergent') === 0) triggerEruption();
    });
  }

  function getState() {
    computeKpi();
    return {
      ageMa: sim.ageMa,
      playing: sim.playing,
      speed: sim.speed,
      landCount: sim.landCount,
      landSeaRatio: sim.kpi.landSea,
      focus: sim.focus,
      boundaryMode: sim.boundary.mode,
      layers: Object.assign({}, sim.layers),
      stripeCount: sim.boundary.stripes.length,
      waveCount: sim.seismo.waves.length,
      cumulativeEnergyJ: sim.cumulativeEnergyJ,
      kpi: Object.assign({}, sim.kpi),
      mantlePower: sim.mantlePower,
      friction: sim.friction,
      driftRate: sim.driftRate,
      magneticReversals: sim.geomag,
      crustThick: sim.boundary.crustThick,
      elevation: sim.boundary.elevation,
      magma: sim.boundary.magma,
      eruption: sim.boundary.eruption,
      stress: sim.boundary.stress,
      polarity: sim.boundary.polarity,
      particleCount: sim.mantle.particles.length,
      hotspotPulse: sim.mantle.hotspotPulse,
      stationX: sim.seismo.stationX,
      sectionCam: sim.sectionCam,
      audioEnabled: sim.audio.enabled,
    };
  }

  function boot() {
    refreshGeo();
    applyMode('convergent-ocean-continent');
    TS.boundary.triggerEruption(sim.boundary);
    TS.seismo.setStation(sim.seismo, 0.62);
    const rec = TS.seismo.trigger(sim.seismo, { mw: 6.1, depthKm: 36, x: 0.5, z: 0.07 });
    sim.cumulativeEnergyJ += rec.energyJ;
    bindUi();
    setPlaying(true);
    setAge(100);
    syncKpiUi();
    root.requestAnimationFrame(loop);
  }

  root.__TECTONIC_SIM__ = {
    getState,
    setAge,
    setPlaying,
    setSpeed: (x) => { sim.speed = x; },
    loadPreset,
    setBoundaryMode: applyMode,
    triggerRupture,
    triggerEruption,
    injectHotspot,
    setLayer: (name, on) => { sim.layers[name] = !!on; },
    setStationX: (x) => TS.seismo.setStation(sim.seismo, x),
    step,
    sim,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(globalThis);
