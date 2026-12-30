(() => {
  'use strict';
  const Eng = window.__EpiEngine;
  const Rnd = window.__EpiRender;

  const $ = (id) => document.getElementById(id);
  const cityCanvas = $('cityCanvas');
  const stackCanvas = $('stackCanvas');
  const dualCanvas = $('dualCanvas');
  const rtCanvas = $('rtCanvas');
  const tradeoffCanvas = $('tradeoffCanvas');
  const radarCanvas = $('radarCanvas');

  let lastTs = performance.now();
  let uiAcc = 0;
  const SECONDS_PER_DAY = 2.4;

  function setText(id, text) {
    const el = $(id);
    if (el) el.textContent = text;
  }

  function syncPolicyWidgets() {
    const p = Eng.policies;
    const pairs = [
      ['chk-mask', 'maskOn'], ['chk-mobility', 'mobilityOn'], ['chk-tracing', 'tracingOn'],
      ['chk-vax', 'vaxOn'], ['chk-surge', 'surgeOn'], ['chk-lockdown', 'lockdownOn']
    ];
    pairs.forEach(([id, key]) => { if ($(id)) $(id).checked = !!p[key]; });
    const sliders = [
      ['rng-mask', 'mask', 'val-mask', (v) => Math.round(v * 100) + '%'],
      ['rng-mobility', 'mobility', 'val-mobility', (v) => Math.round(v * 100) + '%'],
      ['rng-tracing', 'tracing', 'val-tracing', (v) => Math.round(v * 100) + '%'],
      ['rng-vax', 'vax', 'val-vax', (v) => (0.8 + 2.8 * v).toFixed(1) + '%/日'],
      ['rng-surge', 'surge', 'val-surge', (v) => Math.round(v * 100) + '%'],
      ['rng-lockdown', 'lockdown', 'val-lockdown', (v) => Math.round(v * 100) + '%']
    ];
    sliders.forEach(([id, key, vid, fmt]) => {
      if ($(id)) $(id).value = String(Math.round(p[key] * 100));
      setText(vid, fmt(p[key]));
    });
    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === Eng.preset);
    });
  }

  function renderBeds() {
    const box = $('bedMatrix');
    if (!box) return;
    const cap = Eng.icuCap();
    if (box.childElementCount !== cap) {
      box.innerHTML = '';
      for (let i = 0; i < cap; i++) {
        const slot = document.createElement('i');
        slot.className = 'bed-slot icu-slot';
        box.appendChild(slot);
      }
    }
    const overflowN = Eng.agents.filter((a) => a.state === Eng.H && a.overflow).length;
    [...box.children].forEach((el, i) => {
      el.className = 'bed-slot icu-slot';
      if (Eng.beds[i] && Eng.beds[i].occ) el.classList.add('occ');
    });
    if (overflowN > 0 && box.lastElementChild) box.lastElementChild.classList.add('over');
  }

  function updateHud() {
    const g = Eng.getState();
    const c = g.abm;
    const phase = Eng.schedulePhase();
    const hour = Eng.hourOfDay();
    const hh = String(Math.floor(hour)).padStart(2, '0');
    const mm = String(Math.floor((hour % 1) * 60)).padStart(2, '0');
    setText('kpiDay', 'Day ' + g.day.toFixed(1));
    setText('kpiClock', hh + ':' + mm);
    setText('kpiPhase', phase.label);
    $('dayBar').style.width = ((g.day % 1) * 100).toFixed(1) + '%';

    const rt = g.rt;
    setText('kpiRt', rt.toFixed(2));
    setText('kpiRtState', rt > 1.05 ? '扩散中' : rt < 0.95 ? '受控回落' : '临界附近');
    $('kpiRt').style.color = rt > 1 ? 'var(--c-warn)' : 'var(--c-ok)';
    $('rtBar').style.width = Math.min(100, rt / 3 * 100) + '%';
    $('rtBar').style.background = rt > 1 ? 'var(--c-warn)' : 'var(--c-ok)';

    const infected = Eng.N - c.S;
    setText('kpiAttack', (infected / Eng.N * 100).toFixed(1) + '%');
    setText('kpiTotalCases', infected + ' 例');
    setText('kpiVaxPct', '疫苗 ' + (g.vaxCount / Eng.N * 100).toFixed(0) + '%');
    $('attackBar').style.width = (infected / Eng.N * 100) + '%';

    const active = c.E + c.I + c.H;
    setText('kpiActive', String(active));
    setText('kpiEIH', 'E' + c.E + '·I' + c.I + '·H' + c.H);
    setText('kpiActiveDelta', '峰值 ' + Eng.peakActive);
    $('activeBar').style.width = Math.min(100, active / Eng.N * 220) + '%';

    const occ = c.H;
    const cap = g.icuCap;
    setText('kpiIcu', Math.min(occ, cap) + '/' + cap);
    setText('kpiIcuPct', (occ / cap * 100).toFixed(0) + '%');
    setText('kpiOverflow', '溢出 ' + g.overflow);
    $('icuBar').style.width = Math.min(100, occ / cap * 100) + '%';
    $('mapAlertPill').hidden = g.overflow <= 0 && occ <= cap;

    setText('kpiDeaths', String(c.D));
    const recoveredOrDead = c.R + c.D;
    setText('kpiIFR', 'CFR ' + (recoveredOrDead ? (c.D / recoveredOrDead * 100).toFixed(1) : '0.0') + '%');
    $('deathBar').style.width = Math.min(100, c.D / 40 * 100) + '%';

    setText('kpiEco', g.economy.toFixed(1));
    setText('kpiEcoSub', g.economy > 85 ? '开放运行' : g.economy > 60 ? '部分承压' : '明显收缩');
    $('ecoBar').style.width = g.economy + '%';
    $('kpiEco').style.color = g.economy > 70 ? 'var(--c-ok)' : 'var(--c-warn)';

    setText('legS', c.S); setText('legE', c.E); setText('legI', c.I);
    setText('legH', c.H); setText('legR', c.R); setText('legD', c.D);
    setText('infEvents', String(g.infEvents));
    setText('mapSchedulePill', phase.label + ' · 感染事件 ');
    $('mapSchedulePill').innerHTML = phase.label + ' · 感染事件 <strong id="infEvents">' + g.infEvents + '</strong>';
    setText('fpsLabel', Math.round(Eng.fps) + ' FPS');
    setText('popLabel', 'N=' + Eng.N);

    const p = Eng.policies;
    setText('cost-mask', p.maskOn ? ('-' + (6 * p.mask).toFixed(1)) : '0');
    setText('cost-mobility', p.mobilityOn ? ('-' + (22 * p.mobility).toFixed(1)) : '0');
    setText('cost-tracing', p.tracingOn ? ('-' + (5 * p.tracing).toFixed(1)) : '0');
    setText('cost-vax', (g.vaxCount / Eng.N * 100).toFixed(0) + '%');
    setText('cost-surge', '+' + (p.surgeOn ? Math.round(24 * p.surge) : 0));

    const cur = g.currentMetrics;
    setText('curPeak', String(Math.round(cur.peakI)));
    setText('curDeaths', String(cur.deaths));
    setText('curEco', cur.economy.toFixed(1));
    if (g.ghostMetrics) {
      setText('ghPeak', String(Math.round(g.ghostMetrics.peakI)));
      setText('ghDeaths', String(g.ghostMetrics.deaths));
      setText('ghEco', g.ghostMetrics.economy.toFixed(1));
      setText('ghostHint', '已锁定基准对照');
      setText('modalPeak', Math.round(cur.peakI) + ' / ' + Math.round(g.ghostMetrics.peakI));
      setText('modalDeaths', cur.deaths + ' / ' + g.ghostMetrics.deaths);
      setText('modalEco', cur.economy.toFixed(1) + ' / ' + g.ghostMetrics.economy.toFixed(1));
    } else {
      setText('ghPeak', '—'); setText('ghDeaths', '—'); setText('ghEco', '—');
      setText('ghostHint', '尚未锁定基准');
      setText('modalPeak', Math.round(cur.peakI) + ' / —');
      setText('modalDeaths', cur.deaths + ' / —');
      setText('modalEco', cur.economy.toFixed(1) + ' / —');
    }
    renderBeds();
    updateInspector();
  }

  function updateInspector() {
    const box = $('agentInspector');
    if (Eng.selectedId < 0) { box.hidden = true; return; }
    const a = Eng.agents[Eng.selectedId];
    if (!a) { box.hidden = true; return; }
    const home = Eng.DISTRICTS[a.homeId].name;
    const venue = Eng.DISTRICTS[a.venueId].name;
    box.hidden = false;
    setText('inspSummary', '#' + a.id + ' · ' + Eng.STATE_NAMES[a.state] + ' · ' + Eng.ROLE_NAMES[a.role]
      + ' · 家:' + home + ' · 当前:' + venue
      + (a.quarantined ? ' · 居家隔离' : '')
      + (a.vaccinated ? ' · 已接种' : '')
      + (a.overflow ? ' · 院外等候' : ''));
  }

  function drawAll() {
    Rnd.drawCity(cityCanvas);
    Rnd.drawStack(stackCanvas);
    Rnd.drawDual(dualCanvas);
    Rnd.drawRt(rtCanvas);
    Rnd.drawRadar(tradeoffCanvas, true);
    if ($('detailModal').classList.contains('open')) Rnd.drawRadar(radarCanvas, false);
  }

  function tick(ts) {
    const dtReal = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    Eng._fpsAcc += dtReal;
    Eng._fpsFrames++;
    if (Eng._fpsAcc >= 0.5) {
      Eng.fps = Eng._fpsFrames / Eng._fpsAcc;
      Eng._fpsAcc = 0;
      Eng._fpsFrames = 0;
    }
    if (Eng.playing) {
      Eng.simulate((dtReal / SECONDS_PER_DAY) * Eng.speed);
    }
    uiAcc += dtReal;
    drawAll();
    if (uiAcc > 0.12) {
      updateHud();
      uiAcc = 0;
    }
    requestAnimationFrame(tick);
  }

  function bind() {
    $('playBtn').addEventListener('click', () => {
      Eng.playing = !Eng.playing;
      $('playBtn').setAttribute('aria-pressed', Eng.playing ? 'true' : 'false');
      $('playBtn').textContent = Eng.playing ? '暂停' : '继续';
    });
    $('stepBtn').addEventListener('click', () => {
      Eng.simulate(1);
      updateHud();
      drawAll();
    });
    document.querySelectorAll('.speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        Eng.speed = Number(btn.dataset.speed);
        document.querySelectorAll('.speed-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });
    $('resetBtn').addEventListener('click', () => {
      Eng.resetSim(true);
      syncPolicyWidgets();
      updateHud();
      drawAll();
    });
    $('lockGhostBtn').addEventListener('click', () => {
      Eng.lockGhost();
      updateHud();
      drawAll();
    });
    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        Eng.applyPreset(btn.dataset.preset);
        syncPolicyWidgets();
        updateHud();
        drawAll();
      });
    });

    const policyBind = [
      ['chk-mask', 'maskOn', true], ['rng-mask', 'mask', false],
      ['chk-mobility', 'mobilityOn', true], ['rng-mobility', 'mobility', false],
      ['chk-tracing', 'tracingOn', true], ['rng-tracing', 'tracing', false],
      ['chk-vax', 'vaxOn', true], ['rng-vax', 'vax', false],
      ['chk-surge', 'surgeOn', true], ['rng-surge', 'surge', false],
      ['chk-lockdown', 'lockdownOn', true], ['rng-lockdown', 'lockdown', false]
    ];
    policyBind.forEach(([id, key, isCheck]) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('input', () => {
        const val = isCheck ? el.checked : Number(el.value) / 100;
        Eng.setPolicy({ [key]: val });
        syncPolicyWidgets();
        updateHud();
      });
    });

    $('toggleWavesBtn').addEventListener('click', () => {
      Eng.showWaves = !Eng.showWaves;
      $('toggleWavesBtn').classList.toggle('active', Eng.showWaves);
    });
    $('toggleTrailsBtn').addEventListener('click', () => {
      Eng.showTrails = !Eng.showTrails;
      $('toggleTrailsBtn').classList.toggle('active', Eng.showTrails);
    });
    $('toggleLabelsBtn').addEventListener('click', () => {
      Eng.showLabels = !Eng.showLabels;
      $('toggleLabelsBtn').classList.toggle('active', Eng.showLabels);
    });

    cityCanvas.addEventListener('click', (ev) => {
      Eng.selectedId = Rnd.pickAgent(cityCanvas, ev.clientX, ev.clientY);
      updateInspector();
    });
    cityCanvas.addEventListener('mousemove', (ev) => {
      if (ev.buttons) return;
      const id = Rnd.pickAgent(cityCanvas, ev.clientX, ev.clientY);
      cityCanvas.style.cursor = id >= 0 ? 'pointer' : 'default';
    });
    $('inspCloseBtn').addEventListener('click', () => {
      Eng.selectedId = -1;
      updateInspector();
    });
    $('openDetailBtn').addEventListener('click', () => {
      $('detailModal').classList.add('open');
      Rnd.drawRadar(radarCanvas, false);
      updateHud();
    });
    $('closeDetailBtn').addEventListener('click', () => $('detailModal').classList.remove('open'));
    $('detailModal').addEventListener('click', (ev) => {
      if (ev.target === $('detailModal')) $('detailModal').classList.remove('open');
    });

    window.addEventListener('keydown', (ev) => {
      if (ev.code === 'Space') {
        ev.preventDefault();
        $('playBtn').click();
      } else if (ev.key === 'r' || ev.key === 'R') {
        $('resetBtn').click();
      } else if (ev.key === 'g' || ev.key === 'G') {
        $('lockGhostBtn').click();
      }
    });
    window.addEventListener('resize', () => drawAll());
  }

  function boot() {
    Eng.resetSim(false);
    Eng.playing = true;
    bind();
    syncPolicyWidgets();
    updateHud();
    drawAll();

    const api = {
      getState: () => Eng.getState(),
      advanceDays: (d) => { Eng.simulate(Number(d) || 0); updateHud(); drawAll(); return Eng.getState(); },
      applyPreset: (k) => { const st = Eng.applyPreset(k); syncPolicyWidgets(); updateHud(); drawAll(); return st; },
      selectPreset: (k) => api.applyPreset(k),
      reset: (keep) => { Eng.resetSim(!!keep); syncPolicyWidgets(); updateHud(); drawAll(); return Eng.getState(); },
      setPolicy: (p) => { const st = Eng.setPolicy(p); syncPolicyWidgets(); updateHud(); drawAll(); return st; },
      lockGhost: () => { const st = Eng.lockGhost(); updateHud(); drawAll(); return st; },
      getAgentPositions: () => Eng.agents.map((a) => ({ x: a.x, y: a.y, state: a.state })),
      getAgent: (id) => {
        const a = Eng.agents[id];
        if (!a) return null;
        return {
          id: a.id, state: a.state, homeId: a.homeId, workId: a.workId,
          venueId: a.venueId, x: a.x, y: a.y, quarantined: a.quarantined, vaccinated: a.vaccinated
        };
      }
    };
    window.EpiSimAPI = api;
    window.EpiSim = {
      ready: true,
      N: Eng.N,
      getState: api.getState,
      advanceDays: api.advanceDays,
      applyPreset: api.applyPreset,
      reset: api.reset,
      setPolicy: api.setPolicy,
      lockGhost: api.lockGhost
    };
    requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
