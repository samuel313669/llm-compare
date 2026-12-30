(() => {
  'use strict';
  const RI = window.ReefEcoInternal;

  const reefCanvas = document.getElementById('reefCanvas');
  const biomassCanvas = document.getElementById('biomassCanvas');
  const phaseCanvas = document.getElementById('phaseCanvas');
  const foodWebSvg = document.getElementById('foodWebSvg');
  const legendEl = document.getElementById('biomassLegend');

  const state = {
    days: 0,
    playing: true,
    speed: 1,
    preset: 'balanced',
    deltaSst: 0,
    pco2: 420,
    fishParrot: 0,
    fishShark: 0,
    mpa: false,
    heatwaveRemaining: 0,
    dhw: 0,
    hysteresis: 0,
    biomass: RI.defaultBiomass(),
    flows: { efficiency: RI.EFFICIENCY },
    bleachFrac: 0,
    calc: 1,
    shannon: 0,
    agentBoost: { graze: 1, pred: 1, recycle: 1, photo: 1 },
    seed: 177028,
    audio: false
  };

  const pool = new RI.AgentPool(state.seed);
  const renderer = new RI.ReefRenderer(reefCanvas);
  const webViz = new RI.FoodWebViz(foodWebSvg);
  const chartViz = new RI.ChartViz(biomassCanvas, phaseCanvas, legendEl);
  const audio = new RI.ReefAudio();

  function envNow() {
    const heatBonus = state.heatwaveRemaining > 0 ? 3.1 : 0;
    const sst = RI.BASE_SST + state.deltaSst + heatBonus;
    const chem = RI.chemistry(state.pco2, sst);
    const photoBoost = 0.12 * state.biomass[RI.P];
    chem.dissolvedOxygen = RI.clamp(chem.dissolvedOxygen + photoBoost - 0.08 * state.biomass[RI.A], 4.2, 8.8);
    return {
      sst,
      ph: chem.ph,
      omega: chem.omega,
      dissolvedOxygen: chem.dissolvedOxygen,
      hco3: chem.hco3,
      co3: chem.co3,
      pco2: state.pco2,
      fishParrot: state.fishParrot,
      fishShark: state.fishShark,
      mpa: state.mpa,
      dhw: state.dhw,
      hysteresis: state.hysteresis,
      bleachFrac: state.bleachFrac,
      timeScale: state.speed,
      agentBoost: state.agentBoost
    };
  }

  function updateClimate(dtDays) {
    const heatBonus = state.heatwaveRemaining > 0 ? 3.1 : 0;
    const sst = RI.BASE_SST + state.deltaSst + heatBonus;
    const hotspot = sst - (RI.MMM + 1);
    if (hotspot > 0) state.dhw += (hotspot * dtDays) / 7;
    else state.dhw = Math.max(0, state.dhw - 0.12 * dtDays);
    const bleach = RI.bleachingStress(sst, state.dhw, state.bleachFrac);
    state.bleachFrac = bleach.bleach;
    const cover = RI.normalizeCover(state.biomass);
    if (cover.algae > 0.34 && cover.coral < 0.48) {
      state.hysteresis = Math.min(1, state.hysteresis + 0.022 * dtDays);
    } else if (cover.coral > 0.58 && cover.algae < 0.22 && state.biomass[RI.F] > 0.5 && state.dhw < 1.2) {
      state.hysteresis = Math.max(0, state.hysteresis - 0.0028 * dtDays);
    } else if (state.hysteresis > 0.18) {
      state.hysteresis = Math.max(0.14, state.hysteresis - 0.0010 * dtDays);
    }
    if (state.heatwaveRemaining > 0) state.heatwaveRemaining = Math.max(0, state.heatwaveRemaining - dtDays);
    return cover;
  }

  function stepSim(dtDays) {
    const cover = updateClimate(dtDays);
    pool.syncTargets(state.biomass);
    const boost = pool.step(Math.min(0.08, dtDays * 0.35), envNow(), state.biomass, cover);
    state.agentBoost = boost;
    const env = envNow();
    const derived = RI.deriveRates(state.biomass, env);
    state.flows = derived.flows;
    state.calc = derived.calc;
    let left = dtDays;
    while (left > 1e-6) {
      const step = Math.min(0.2, left);
      state.biomass = RI.rk4Step(state.biomass, step, envNow());
      left -= step;
    }
    state.days += dtDays;
    state.shannon = RI.shannon(state.biomass);
    chartViz.pushSample(state.days, state.biomass);
    updateKpi();
    webViz.update(state.flows, state.biomass);
  }

  function updateKpi() {
    const env = envNow();
    const cover = RI.normalizeCover(state.biomass);
    const set = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    set('kpiSst', env.sst.toFixed(1) + ' °C');
    set('kpiPh', env.ph.toFixed(2));
    set('kpiOmega', env.omega.toFixed(2));
    set('kpiDo', env.dissolvedOxygen.toFixed(1) + ' mg/L');
    set('kpiCoral', (cover.coral * 100).toFixed(0) + '%');
    set('kpiAlgae', (cover.algae * 100).toFixed(0) + '%');
    set('kpiDhw', state.dhw.toFixed(1) + ' °C·周');
    set('kpiShannon', state.shannon.toFixed(2));
    set('simDays', state.days.toFixed(1));
    const overlay = document.getElementById('mpaOverlay');
    if (overlay) overlay.hidden = !state.mpa;
    const status = document.getElementById('reefStatus');
    if (status) {
      if (state.hysteresis > 0.35) status.textContent = '藻类劣质稳态 · 滞后锁定';
      else if (state.bleachFrac > 0.45) status.textContent = '热白化进行中';
      else if (env.omega < 2.2) status.textContent = '酸化抑制钙化';
      else if (cover.algae > 0.32) status.textContent = '藻相扩张';
      else status.textContent = '礁盘相对平衡';
    }
  }

  function applyControlsFromPreset(key) {
    const p = RI.PRESETS[key] || RI.PRESETS.balanced;
    state.preset = RI.PRESETS[key] ? key : 'balanced';
    state.deltaSst = p.deltaSst;
    state.pco2 = p.pco2;
    state.fishParrot = p.fishParrot;
    state.fishShark = p.fishShark;
    state.mpa = p.mpa;
    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = String(v);
    };
    setVal('sliderSst', p.deltaSst);
    setVal('sliderCo2', p.pco2);
    setVal('sliderFishParrot', p.fishParrot);
    setVal('sliderFishShark', p.fishShark);
    const mpa = document.getElementById('chkMpa');
    if (mpa) mpa.checked = p.mpa;
    document.querySelectorAll('.btn.preset').forEach((b) => {
      b.classList.toggle('active', b.dataset.preset === state.preset);
    });
    refreshSliderOutputs();
  }

  function refreshSliderOutputs() {
    const sst = document.getElementById('outSst');
    const co2 = document.getElementById('outCo2');
    const fp = document.getElementById('outFishParrot');
    const fs = document.getElementById('outFishShark');
    if (sst) sst.textContent = (state.deltaSst >= 0 ? '+' : '') + state.deltaSst.toFixed(1) + '°C';
    if (co2) co2.textContent = state.pco2.toFixed(0) + ' ppm';
    if (fp) fp.textContent = Math.round(state.fishParrot * 100) + '%';
    if (fs) fs.textContent = Math.round(state.fishShark * 100) + '%';
  }

  function resetSim(keepPreset) {
    if (!keepPreset) applyControlsFromPreset('balanced');
    state.days = 0;
    state.dhw = 0;
    state.hysteresis = 0;
    state.bleachFrac = 0;
    state.heatwaveRemaining = 0;
    state.biomass = RI.defaultBiomass();
    state.shannon = RI.shannon(state.biomass);
    chartViz.history = [];
    pool.reset(state.seed);
    chartViz.pushSample(0, state.biomass);
    updateKpi();
    webViz.update(state.flows, state.biomass);
  }

  function showDetail(pick) {
    const card = document.getElementById('detailCard');
    const title = document.getElementById('detailTitle');
    const body = document.getElementById('detailBody');
    if (!pick) { card.hidden = true; return; }
    card.hidden = false;
    const env = envNow();
    if (pick.kind === 'coral') {
      const col = pick.ref;
      title.textContent = col.kind === 'brain' ? '脑珊瑚群落' : col.kind === 'table' ? '桌形珊瑚群落' : '鹿角珊瑚群落';
      body.innerHTML =
        '<dt>健康度</dt><dd>' + (col.health * 100).toFixed(0) + '%</dd>' +
        '<dt>白化胁迫</dt><dd>' + (state.bleachFrac * 100).toFixed(0) + '%</dd>' +
        '<dt>钙化潜力</dt><dd>' + (state.calc * 100).toFixed(0) + '%</dd>' +
        '<dt>能量摄入</dt><dd>虫黄藻光合共生 + 触手捕食浮游</dd>' +
        '<dt>生态位</dt><dd>造礁工程师 · 提供鱼类庇护所空间容量</dd>';
    } else {
      const a = pick.ref;
      const names = {
        parrot: '鹦嘴鱼',
        shark: '礁鲨',
        urchin: '海胆',
        decomp: '海参/分解者',
        plankton: '浮游植物与虫黄藻'
      };
      const niche = {
        parrot: '关键草食者 · 啃食藻类并排泄珊瑚沙',
        shark: '顶级掠食者 · 维持营养级联',
        urchin: '底栖刮食者 · 抑藻但可啃食幼珊瑚',
        decomp: '碎屑循环 · 再生无机营养盐',
        plankton: '初级生产者 · 光合产氧与珊瑚着色'
      };
      title.textContent = names[a.type] || a.type;
      body.innerHTML =
        '<dt>健康度</dt><dd>' + (a.energy * 100).toFixed(0) + '%</dd>' +
        '<dt>能量摄入</dt><dd>' + (a.energy * 12.4).toFixed(1) + ' kJ/d 当量</dd>' +
        '<dt>空间位置</dt><dd>' + a.x.toFixed(0) + ', ' + a.y.toFixed(0) + '</dd>' +
        '<dt>水体</dt><dd>SST ' + env.sst.toFixed(1) + '°C · pH ' + env.ph.toFixed(2) + '</dd>' +
        '<dt>生态位</dt><dd>' + (niche[a.type] || '') + '</dd>';
    }
  }

  function bindUi() {
    document.getElementById('playBtn').addEventListener('click', () => {
      state.playing = !state.playing;
      document.getElementById('playBtn').setAttribute('aria-pressed', String(state.playing));
      document.getElementById('playBtn').textContent = state.playing ? '❚❚' : '▶';
    });
    document.querySelectorAll('.btn.speed').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.speed = parseFloat(btn.dataset.speed);
        document.querySelectorAll('.btn.speed').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });
    document.getElementById('resetBtn').addEventListener('click', () => resetSim(true));
    document.querySelectorAll('.tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach((t) => {
          t.classList.toggle('active', t === tab);
          t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
        });
        document.querySelectorAll('.panel-view').forEach((p) => {
          p.classList.toggle('active', p.dataset.panel === tab.dataset.panel);
        });
        requestAnimationFrame(() => {
          chartViz.resize();
          chartViz.draw();
          requestAnimationFrame(() => { chartViz.resize(); chartViz.draw(); });
        });
      });
    });
    document.querySelectorAll('.btn.preset').forEach((btn) => {
      btn.addEventListener('click', () => applyControlsFromPreset(btn.dataset.preset));
    });
    const bindSlider = (id, key) => {
      const el = document.getElementById(id);
      el.addEventListener('input', () => {
        state[key] = parseFloat(el.value);
        refreshSliderOutputs();
      });
    };
    bindSlider('sliderSst', 'deltaSst');
    bindSlider('sliderCo2', 'pco2');
    bindSlider('sliderFishParrot', 'fishParrot');
    bindSlider('sliderFishShark', 'fishShark');
    document.getElementById('chkMpa').addEventListener('change', (e) => {
      state.mpa = e.target.checked;
      updateKpi();
    });
    document.getElementById('chkAudio').addEventListener('change', (e) => {
      state.audio = e.target.checked;
      audio.setEnabled(state.audio);
    });
    document.getElementById('btnHeatwave').addEventListener('click', () => {
      state.heatwaveRemaining = 16;
    });
    document.getElementById('detailClose').addEventListener('click', () => showDetail(null));
    document.querySelectorAll('input[name="phasePair"]').forEach((r) => {
      r.addEventListener('change', () => {
        if (r.checked) chartViz.setPhasePair(r.value);
      });
    });
    reefCanvas.addEventListener('click', (ev) => {
      const w = renderer.screenToWorld(ev.clientX, ev.clientY);
      showDetail(pool.pick(w.x, w.y));
    });
    foodWebSvg.addEventListener('click', (ev) => {
      const g = ev.target.closest('.food-node');
      if (!g) return;
      const i = parseInt(g.dataset.species, 10);
      showDetail({
        kind: 'agent',
        ref: { type: 'plankton', energy: Math.min(1, state.biomass[i] / 1.4), x: 0, y: 0 }
      });
      document.getElementById('detailTitle').textContent = RI.SPECIES[i];
      document.getElementById('detailBody').innerHTML =
        '<dt>营养级</dt><dd>' + RI.TROPHIC[i] + '</dd>' +
        '<dt>健康度</dt><dd>生物量 ' + state.biomass[i].toFixed(3) + '</dd>' +
        '<dt>能量摄入</dt><dd>食物网传递效率 ' + (RI.EFFICIENCY * 100).toFixed(0) + '%</dd>' +
        '<dt>生态位</dt><dd>' + RI.TROPHIC[i] + '</dd>';
    });
    window.addEventListener('resize', () => {
      renderer.resize();
      chartViz.resize();
    });
  }

  let lastT = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (state.playing) stepSim(dt * state.speed * 0.42);
    const env = envNow();
    const cover = RI.normalizeCover(state.biomass);
    cover.bleach = state.bleachFrac;
    renderer.draw(env, pool, cover, state.days);
    chartViz.draw();
    audio.tick(dt, 0.4 + state.biomass[RI.P] * 0.2);
    requestAnimationFrame(frame);
  }

  function getState() {
    const env = envNow();
    const cover = RI.normalizeCover(state.biomass);
    return {
      days: state.days,
      preset: state.preset,
      playing: state.playing,
      speed: state.speed,
      biomass: state.biomass.slice(),
      ode: { sum: state.biomass.reduce((a, b) => a + b, 0), y: state.biomass.slice() },
      abm: {
        agents: pool.agents.length,
        corals: pool.coralColonies.length,
        parrot: pool.count('parrot'),
        shark: pool.count('shark'),
        grazeEvents: pool.grazeEvents
      },
      env,
      cover,
      dhw: state.dhw,
      hysteresis: state.hysteresis,
      historyLen: chartViz.history.length,
      flows: Object.assign({ efficiency: RI.EFFICIENCY }, state.flows),
      mpa: state.mpa,
      bleachFrac: state.bleachFrac,
      calc: state.calc,
      shannon: state.shannon,
      agentBoost: Object.assign({}, state.agentBoost),
      heatwave: state.heatwaveRemaining,
      audio: state.audio
    };
  }

  window.ReefEco = {
    ready: false,
    getState,
    chemistry: (pco2, sst) => RI.chemistry(pco2, sst),
    inspectZones: () => RI.ZONES.map((z) => z.name),
    advanceDays(n) {
      const steps = Math.max(1, Math.ceil(n * 5));
      const sub = n / steps;
      for (let i = 0; i < steps; i++) stepSim(sub);
      return getState();
    },
    applyPreset(key) {
      applyControlsFromPreset(key);
      return getState();
    },
    reset(keepPreset) {
      resetSim(!!keepPreset);
      return getState();
    },
    setPlaying(v) {
      state.playing = !!v;
      return getState();
    },
    setFishing(parrot, shark) {
      state.fishParrot = RI.clamp(parrot, 0, 1);
      state.fishShark = RI.clamp(shark, 0, 1);
      const a = document.getElementById('sliderFishParrot');
      const b = document.getElementById('sliderFishShark');
      if (a) a.value = String(state.fishParrot);
      if (b) b.value = String(state.fishShark);
      refreshSliderOutputs();
      return getState();
    }
  };

  window.ReefEcoAPI = {
    getAgentPositions() {
      return pool.agents.map((a) => ({ x: a.x, y: a.y, type: a.type }));
    }
  };

  bindUi();
  applyControlsFromPreset('balanced');
  state.shannon = RI.shannon(state.biomass);
  chartViz.pushSample(0, state.biomass);
  renderer.resize();
  chartViz.resize();
  updateKpi();
  webViz.update(RI.deriveRates(state.biomass, envNow()).flows, state.biomass);
  window.ReefEco.ready = true;
  requestAnimationFrame(frame);
})();
