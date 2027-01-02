/* ==================== 60-main.js · 应用主循环 / 全局 API ==================== */
(function () {
  'use strict';
  const CP = window.CP;
  const $ = (id) => document.getElementById(id);

  const App = {
    simTime: 0,
    paused: false,
    rhythmId: 'nsr',
    lastNow: 0,
    lastUi: 0,
    alarm: false,
  };

  const engine = new CP.BeatEngine();
  const monitor = new CP.EcgMonitor($('ecgCanvas'), engine);
  const heart = new CP.HeartView(engine);
  const audio = new CP.AudioEngine();
  const vitals = new CP.VitalsModel();

  /* ---------- Toast 提示条 ---------- */
  let toastTimer = 0;
  function showToast(text, kind, ms) {
    const el = $('toast');
    if (!el) return;
    el.textContent = text;
    el.className = 'toast' + (kind ? ' ' + kind : '');
    void el.offsetWidth;           // 强制重排：连续触发时过渡动画可重复播放
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.classList.remove('show'); toastTimer = 0; }, ms || 2600);
  }

  /* ---------- AED 200J 电除颤状态机（VF 时顶部抢救条） ---------- */
  const aed = new CP.AedController({
    audio,
    toast: showToast,
    onShock: () => setRhythm('nsr'),
  });

  /* ---------- 临床机制科普卡片（7 种节律） ---------- */
  function renderKnowledge(id) {
    const k = (CP.KNOWLEDGE && CP.KNOWLEDGE[id]) || CP.KNOWLEDGE.nsr;
    $('knName').textContent = k.name;
    $('knEn').textContent = k.en;
    const badge = $('knBadge');
    badge.textContent = k.badge;
    badge.classList.toggle('warn', k.tone === 'warn');
    badge.classList.toggle('crit', k.tone === 'crit');
    $('knMechanism').innerHTML = k.mechanism;
    $('knEcg').innerHTML = k.ecg.map((s) => '<li>' + s + '</li>').join('');
    $('knClinic').innerHTML = k.clinic;
    $('knAed').classList.toggle('show', id === 'vf');
  }

  /* 生命体征 DOM 缓存 */
  const VITAL_KEYS = ['hr', 'spo2', 'abp', 'resp'];
  const vitalEls = {};
  for (const k of VITAL_KEYS) vitalEls[k] = document.querySelector('.vital[data-vital="' + k + '"]');

  /* ---------- 节律切换 ---------- */
  function setRhythm(id) {
    if (!CP.RHYTHMS[id]) return;
    App.rhythmId = id;
    engine.setRhythm(id, App.simTime);
    const meta = CP.RHYTHMS[id];
    document.querySelectorAll('.rhythm-btn').forEach((b) => {
      const on = b.dataset.rhythm === id;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('rhythmPillName').textContent = meta.name;
    $('rhythmPillRate').textContent = meta.rateText;
    vitals.snapHR(engine.computeHR(App.simTime));
    audio.resetAlarm();
    renderKnowledge(id);
    aed.onRhythmChange(id);
    renderNow();
  }

  /* ---------- 暂停 / 定格测量 ---------- */
  function setPaused(v) {
    App.paused = !!v;
    monitor.setMeasureActive(App.paused);
    const btn = $('pauseBtn');
    btn.classList.toggle('active', App.paused);
    $('pauseBtnText').textContent = App.paused ? '继续运行' : '暂停 · 定格测量';
    $('ecgPausedTag').classList.toggle('on', App.paused);
    $('measurePanel').classList.toggle('on', App.paused);
    updateMeasureReadout();
    renderNow();
  }

  function updateMeasureReadout() {
    const d = monitor.measureDelta();
    $('measureDelta').textContent = String(d.ms);
    $('measureBpm').textContent = d.bpm == null ? '--' : String(d.bpm);
  }
  monitor.onMeasure = updateMeasureReadout;

  /* ---------- 生命体征数显 / 报警联动 ---------- */
  function updateReadouts() {
    const id = App.rhythmId;
    const meta = CP.RHYTHMS[id];
    const hr = engine.computeHR(App.simTime);
    const r = vitals.read(id, hr);
    $('hrValue').textContent = r.hrText;
    $('spo2Value').textContent = String(r.spo2);
    $('abpValue').textContent = r.sys + '/' + r.dia;
    $('abpMap').textContent = String(r.map);
    $('respValue').textContent = String(r.resp);
    $('hrFoot').textContent = r.hrFoot;
    $('spo2Foot').textContent = r.spo2Foot;
    $('respFoot').textContent = r.respFoot;
    for (const k of VITAL_KEYS) {
      const el = vitalEls[k];
      if (!el) continue;
      const st = r.status[k];
      el.classList.toggle('warn', st === 'warn');
      el.classList.toggle('crit', st === 'crit');
    }
    // 报警：仅危急节律（室颤）触发红色 ALARM
    const alarm = !!meta.alarm;
    App.alarm = alarm;
    $('alarmBanner').classList.toggle('on', alarm);
    document.body.classList.toggle('alarm', alarm);
    $('sysState').classList.toggle('alarm', alarm);
    $('sysStateText').textContent = alarm ? 'ALARM' : 'MONITORING';
    $('alarmDetail').textContent = alarm ? '室颤 VF · SpO₂ 骤降 · 循环停止' : '';
    const pill = $('rhythmPill');
    pill.classList.toggle('alert', meta.tone === 'crit');
    pill.classList.toggle('warn', meta.tone === 'warn');
    audio.setSpo2(vitals.v.spo2);
  }

  /* ---------- 立即重绘：状态变更后同步刷新 ECG / 心脏 / 读数 ---------- */
  function renderNow() {
    monitor.draw(App.simTime);
    heart.update(App.simTime);
    updateReadouts();
    updateAudioUi();
  }

  /* ---------- 推进模拟时钟（实时） ---------- */
  function advanceTo(t) {
    const prev = App.simTime;
    const dt = t - prev;
    if (!(dt > 0)) return;
    App.simTime = t;
    engine.ensure(t, 12);
    audio.updateSim(prev, t, { beats: engine.beats, alarm: App.alarm, spo2: vitals.v.spo2 });
    vitals.step(dt, App.rhythmId, engine.computeHR(t));
  }

  function seek(t) {
    t = Number(t) || 0;
    const prev = App.simTime;
    if (t < engine.t0 - 0.01 || t > engine.t0 + 4.5) {
      engine.setRhythm(App.rhythmId, t);
    }
    App.simTime = t;
    engine.ensure(t, 12);
    // 模拟时钟跳变：生理指标按模拟时长快进（不补播声音）
    if (t > prev) vitals.step(t - prev, App.rhythmId, engine.computeHR(t));
    audio.resetAlarm();
    renderNow();
  }

  /* ---------- 主循环 ---------- */
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - App.lastNow) / 1000));
    App.lastNow = now;
    if (!App.paused) {
      advanceTo(App.simTime + dt);
    }
    monitor.draw(App.simTime);
    heart.update(App.simTime);
    if (now - App.lastUi > 120) {
      App.lastUi = now;
      updateReadouts();
    }
    requestAnimationFrame(frame);
  }

  /* ---------- 音效控制 UI ---------- */
  function updateAudioUi() {
    const a = audio.getState();
    $('audioMonitorVolVal').textContent = String(Math.round(a.monitorVol));
    $('audioHeartVolVal').textContent = String(Math.round(a.heartVol));
    if (a.running || !a.supported) $('audioHint').classList.add('hide');
    else $('audioHint').classList.remove('hide');
  }

  function bindAudioUi() {
    const mt = $('audioMonitorToggle'), mv = $('audioMonitorVol');
    const ht = $('audioHeartToggle'), hv = $('audioHeartVol');
    mt.checked = audio.monitorOn;
    mv.value = String(audio.monitorVol);
    ht.checked = audio.heartOn;
    hv.value = String(audio.heartVol);
    mt.addEventListener('change', () => { audio.setMonitor(mt.checked); updateAudioUi(); });
    mv.addEventListener('input', () => { audio.setMonitorVol(mv.value); updateAudioUi(); });
    ht.addEventListener('change', () => { audio.setHeart(ht.checked); updateAudioUi(); });
    hv.addEventListener('input', () => { audio.setHeartVol(hv.value); updateAudioUi(); });
    const hint = $('audioHint');
    if (!audio.supported) {
      hint.textContent = '当前浏览器不支持 Web Audio';
      return;
    }
    audio.onStateChange = (running) => { if (running) hint.classList.add('hide'); };
    const tryUnlock = () => { audio.unlock().then((ok) => { if (ok) hint.classList.add('hide'); }); };
    ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => {
      window.addEventListener(ev, tryUnlock, { passive: true });
    });
    // 若浏览器已允许自动播放（或被 --autoplay-policy=no-user-gesture-required 放开）则立即生效
    tryUnlock();
  }

  /* ---------- 事件绑定 ---------- */
  document.querySelectorAll('.rhythm-btn').forEach((b) => {
    b.addEventListener('click', () => setRhythm(b.dataset.rhythm));
  });
  $('pauseBtn').addEventListener('click', () => setPaused(!App.paused));
  bindAudioUi();

  /* ---------- 初始化 ---------- */
  engine.setRhythm('nsr', 0);
  renderKnowledge('nsr');
  aed.onRhythmChange('nsr');
  updateMeasureReadout();
  renderNow();
  App.lastNow = performance.now();
  requestAnimationFrame(frame);

  /* ---------- 对外 API / 测试钩子 ---------- */
  window.CardioPulse = {
    version: '1.0.0',
    ready: true,
    api: {
      setRhythm,
      getRhythm: () => App.rhythmId,
      setPaused,
      isPaused: () => App.paused,
      getTime: () => App.simTime,
      seek,
      getBeats: () => engine.beats,
      ecgAt: (t) => engine.ecgAt(t),
      getHR: () => engine.computeHR(App.simTime),
      getMonitor: () => monitor,
      getHeart: () => heart,
      getEngine: () => engine,
      heartStateAt: (t) => CP.heartStateAt(engine, t == null ? App.simTime : t),
      getHeartState: () => CP.heartStateAt(engine, App.simTime),
      getVitals: () => vitals,
      getAudio: () => audio,
      getAed: () => aed,
      getKnowledge: () => CP.KNOWLEDGE,
      toast: showToast,
      getVitalsReadout: () => vitals.read(App.rhythmId, engine.computeHR(App.simTime)),
      beepFreq: CP.beepFreq,
      renderAudioProbe: CP.renderAudioProbe,
      advance: (t) => advanceTo(t),
      stepSim: (dt) => advanceTo(App.simTime + dt),
      render: () => renderNow(),
      getState: () => ({
        rhythm: App.rhythmId, paused: App.paused, simTime: App.simTime,
        hr: engine.computeHR(App.simTime), alarm: App.alarm,
      }),
    },
    test: {
      preview: CP.preview,
      sampleSignal: CP.sampleSignal,
      rhythms: CP.RHYTHM_LIST,
    },
  };
})();