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
    co2: 0,
    fishParrot: 0,
    fishShark: 0,
    mpa: false,
    heatwaveRemaining: 0,
    dhw: 0,
    hysteresis: 0,
    biomass: RI.defaultBiomass(),
    flows: {},
    bleachFrac: 0,
    seed: 177028
  };

  const pool = new RI.AgentPool(state.seed);
  const renderer = new RI.ReefRenderer(reefCanvas);
  const webViz = new RI.FoodWebViz(foodWebSvg);
  const chartViz = new RI.ChartViz(biomassCanvas, phaseCanvas, legendEl);
  const audio = new RI.ReefAudio();

  function envNow() {
    const chem = RI.chemistryFromCo2(state.co2);
    const heatBonus = state.heatwaveRemaining > 0 ? 3 : 0;
    const sst = RI.BASE_SST + state.deltaSst + heatBonus;
    if (sst > RI.BASE_SST + 1) state.dhw += (sst - RI.BASE_SST - 1) * 0.12;
    else state.dhw = Math.max(0, state.dhw - 0.08);
    const bleach = RI.bleachingStress(sst, state.bleachFrac, state.dhw);
    state.bleachFrac = bleach.symLoss;
    const cover = RI.normalizeCover(state.biomass);
    if (cover.algae > 0.55 && cover.coral < 0.35) state.hysteresis = Math.min(1, state.hysteresis + 0.002);
    else if (cover.coral > 0.5 && cover.algae < 0.35) state.hysteresis = Math.max(0, state.hysteresis - 0.003);

    return {
      sst,
      ph: chem.ph,
      omega: chem.omega,
      dissolvedOxygen: chem.dissolvedOxygen,
      fishParrot: state.fishParrot,
      fishShark: state.fishShark,
      mpa: state.mpa,
      dhw: state.dhw,
      hysteresis: state.hysteresis,
      bleachFrac: state.bleachFrac,
      timeScale: state.speed
    };
  }

  function syncAgents(ab) {
    const cover = RI.normalizeCover(state.biomass);
    cover.bleach = state.bleachFrac;
    pool.syncTargets(state.biomass, cover);
    return pool.step(1 / 60, { ...envNow(), agentBoost: ab }, state.biomass);
  }

  function stepSim(dtDays) {
    const env = envNow();
    const ab = { graze: 1, pred: 1 };
    const agentFx = syncAgents(ab);
    env.agentBoost = agentFx;
    const derived = RI.deriveRates(state.biomass, env);
    state.flows = derived.flows;
    const sub = Math.min(dtDays, 0.25);
    let left = dtDays;
    while (left > 0) {
      const step = Math.min(sub, left);
      state.biomass = RI.rk4Step(state.biomass, step, env);
      left -= step;
    }
    if (state.heatwaveRemaining > 0) state.heatwaveRemaining -= dtDays;
    state.days += dtDays;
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
    set('kpiSst', `${env.sst.toFixed(1)} °C`);
    set('kpiPh', env.ph.toFixed(2));
    set('kpiOmega', env.omega.toFixed(2));
    set('kpiDo', `${env.dissolvedOxygen.toFixed(1)} mg/L`);
    set('kpiCoral', `${(cover.coral * 100).toFixed(0)}%`);
    set('kpiAlgae', `${(cover.algae * 100).toFixed(0)}%`);
    set('kpiDhw', `${env.dhw.toFixed(1)} °C·周`);
    set('kpiShannon', RI.shannon(state.biomass).toFixed(2));
    set('simDays', state.days.toFixed(1));
    document.getElementById('mpaOverlay').hidden = !state.mpa;
  }

  function applyControlsFromPreset(key) {
    const p = RI.PRESETS[key] || RI.PRESETS.balanced;
    state.preset = key;
    state.deltaSst = p.deltaSst;
    state.co2 = p.co2;
    state.fishParrot = p.fishParrot;
    state.fishShark = p.fishShark;
    state.mpa = p.mpa;
    document.getElementById('sliderSst').value = String(p.deltaSst);
    document.getElementById('sliderCo2').value = String(p.co2);
    document.getElementById('sliderFishParrot').value = String(p.fishParrot);
    document.getElementById('sliderFishShark').value = String(p.fishShark);
    document.getElementById('chkMpa').checked = p.mpa;
    refreshSliderOutputs();
  }

  function refreshSliderOutputs() {
    document.getElementById('outSst').textContent = `${state.deltaSst >= 0 ? '+' : ''}${state.deltaSst.toFixed(1)}°C`;
    document.getElementById('outCo2').textContent = `+${state.co2} ppm`;
    document.getElementById('outFishParrot').textContent = `${Math.round(state.fishParrot * 100)}%`;
    document.getElementById('outFishShark').textContent = `${Math.round(state.fishShark * 100)}%`;
  }

  function resetSim(keepPreset) {
    if (!keepPreset) applyControlsFromPreset('balanced');
    state.days = 0;
    state.dhw = 0;
    state.hysteresis = 0;
    state.bleachFrac = 0;
    state.heatwaveRemaining = 0;
    state.biomass = RI.defaultBiomass();
    chartViz.history = [];
    pool.agents = [];
    pool.coralColonies = [];
    pool.snow = [];
    pool._spawnAll();
    chartViz.pushSample(0, state.biomass);
    updateKpi();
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
      title.textContent = '造礁珊瑚群落';
      body.innerHTML = `
        <dt>健康度</dt><dd>${(col.health * 100).toFixed(0)}%</dd>
        <dt>白化胁迫</dt><dd>${(state.bleachFrac * 100).toFixed(0)}%</dd>
        <dt>钙化潜力</dt><dd>${(RI.deriveRates(state.biomass, env).calc * 100).toFixed(0)}%</dd>
        <dt>生态位</dt><dd>三维栖息地工程师 · 庇护鱼类</dd>`;
    } else {
      const a = pick.ref;
      const names = { parrot: '鹦嘴鱼', shark: '礁鲨', urchin: '海胆', decomp: '分解者', plankton: '浮游生产者' };
      title.textContent = names[a.type] || a.type;
      body.innerHTML = `
        <dt>个体能量</dt><dd>${(a.energy * 100).toFixed(0)}%</dd>
        <dt>空间位置</dt><dd>${a.x.toFixed(0)}, ${a.y.toFixed(0)}</dd>
        <dt>种群生物量</dt><dd>${state.biomass[RI.F].toFixed(2)} (F 为例)</dd>
        <dt>行为</dt><dd>${a.type === 'parrot' ? '群游啃藻' : a.type === 'shark' ? '顶级捕食' : '底栖生态位'}</dd>`;
    }
  }

  function bindUi() {
    document.getElementById('playBtn').addEventListener('click', () => {
      state.playing = !state.playing;
      document.getElementById('playBtn').setAttribute('aria-pressed', String(state.playing));
      document.getElementById('playBtn').textContent = state.playing ? '▮▮' : '▶';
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
        requestAnimationFrame(() => { chartViz.resize(); chartViz.draw(); });
      });
    });
    document.querySelectorAll('.btn.preset').forEach((btn) => {
      btn.addEventListener('click', () => applyControlsFromPreset(btn.dataset.preset));
    });
    const bindSlider = (id, key, isFloat = true) => {
      const el = document.getElementById(id);
      el.addEventListener('input', () => {
        state[key] = isFloat ? parseFloat(el.value) : el.value;
        refreshSliderOutputs();
      });
    };
    bindSlider('sliderSst', 'deltaSst');
    bindSlider('sliderCo2', 'co2');
    bindSlider('sliderFishParrot', 'fishParrot');
    bindSlider('sliderFishShark', 'fishShark');
    document.getElementById('chkMpa').addEventListener('change', (e) => {
      state.mpa = e.target.checked;
      updateKpi();
    });
    document.getElementById('chkAudio').addEventListener('change', (e) => {
      audio.setEnabled(e.target.checked);
    });
    document.getElementById('btnHeatwave').addEventListener('click', () => {
      state.heatwaveRemaining = 14;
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
        ref: { type: 'plankton', energy: state.biomass[i] / 2, x: 0, y: 0 }
      });
      document.getElementById('detailTitle').textContent = RI.SPECIES[i];
      document.getElementById('detailBody').innerHTML = `
        <dt>营养级</dt><dd>${RI.TROPHIC_LABELS[i]}</dd>
        <dt>归一化生物量</dt><dd>${state.biomass[i].toFixed(3)}</dd>
        <dt>能量摄入率</dt><dd>${(state.flows.dToP || 0).toFixed(3)} → 回流</dd>`;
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
    if (state.playing) {
      stepSim(dt * state.speed * 0.35);
    }
    const env = envNow();
    const cover = RI.normalizeCover(state.biomass);
    cover.bleach = state.bleachFrac;
    renderer.draw(env, pool, cover, state.days);
    chartViz.draw();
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
        parrot: pool.agents.filter((a) => a.type === 'parrot').length,
        shark: pool.agents.filter((a) => a.type === 'shark').length
      },
      env,
      cover,
      dhw: state.dhw,
      hysteresis: state.hysteresis,
      historyLen: chartViz.history.length,
      flows: { ...state.flows },
      mpa: state.mpa
    };
  }

  window.ReefEco = {
    ready: false,
    getState,
    advanceDays(n) {
      const steps = Math.max(1, Math.ceil(n * 4));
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
    }
  };

  window.ReefEcoAPI = {
    getAgentPositions() {
      return pool.agents.map((a) => ({ x: a.x, y: a.y, type: a.type }));
    }
  };

  bindUi();
  applyControlsFromPreset('balanced');
  chartViz.pushSample(0, state.biomass);
  renderer.resize();
  chartViz.resize();
  updateKpi();
  webViz.update(state.flows, state.biomass);
  window.ReefEco.ready = true;
  requestAnimationFrame(frame);
})();