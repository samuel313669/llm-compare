const audioEngine = new GuZhengAudioEngine(24);
const stageCanvas = document.getElementById('stageCanvas');

const state = {
  inst: 'guzheng',
  tuneKey: 'D',
  fineOffsets: {
    guzheng: new Float32Array(21),
    guqin: new Float32Array(7),
    pipa: new Float32Array(4)
  },
  strings: Array.from({ length: 21 }, (_, i) => ({
    amp: 0, flash: 0, age: 0, phase: Math.random() * 6.28,
    pluckPos: 0.28, bridgeXCur: 0.34, bridgeXTgt: 0.34, targetBendCents: 0
  })),
  pipaFret: [0, 0, 0, 0],
  geo: { W: 1280, H: 444, dpr: 1, wfTop: 0, wfBot: 134, bodyX: 20, bodyY: 142, bodyW: 1240, bodyH: 292, innerX: 48, innerY: 162, innerW: 1184, innerH: 252 },
  particles: [],
  ripples: [],
  pointer: { down: false, lastStr: null, bend: false, x: 0, y: 0 },
  bendStr: null,
  velocity: 0.78,
  defaultTech: 'tuo',
  shiftDown: false,
  lunzhi: false,
  lastPluckedStr: 8,
  allScores: BUILTIN_SCORES.slice(),
  scoreIdx: 0,
  noteCursor: 0,
  playBeat: 0,
  playing: false,
  practice: false,
  practiceTarget: -1,
  loopScore: false,
  tempo: 1,
  lastPlayTs: 0,
  recording: false,
  recEvents: [],
  recBend: [],
  recStartTs: 0,
  recDurationMs: 0,
  replaying: false,
  replayPaused: false,
  replayStartTs: 0,
  replayElapsed: 0,
  replayIdx: 0,
  replayBendIdx: 0,
  loopRec: false,
  tremoloTimer: 0
};

function setStatus(msg) {
  document.getElementById('statusLine').textContent = msg;
  document.getElementById('liveAnnounce').textContent = msg;
}

function hideUnlockBanner() {
  document.getElementById('unlockBanner').classList.add('hidden');
}

function updateAudioUI() {
  const running = audioEngine.ctx && audioEngine.ctx.state === 'running' && !audioEngine.muted;
  const btn = document.getElementById('btnAudio');
  btn.setAttribute('aria-pressed', running ? 'true' : 'false');
  btn.classList.toggle('btn-audio-locked', !running);
  document.getElementById('audioLbl').textContent = running ? '有声' : '启音';
  if (running) hideUnlockBanner();
}

function updateTuningSummary() {
  const strip = document.getElementById('tuningStrip');
  strip.innerHTML = '';
  const count = getActiveStringCount();
  for (let i = 0; i < count; i++) {
    const chip = document.createElement('span');
    chip.className = 'tuning-chip' + (state.inst === 'guzheng' && GREEN_INDICES_GZ.has(i) ? ' green' : '');
    chip.textContent = midiToName(midiOfString(i));
    chip.title = midiToFreq(midiOfString(i)).toFixed(1) + ' Hz';
    strip.appendChild(chip);
  }
}

function refreshInstrumentChrome() {
  const info = INST_INFO[state.inst];
  document.getElementById('instName').textContent = info.name;
  document.getElementById('instTag').textContent = info.tag;
  document.getElementById('instDesc').textContent = info.desc;
  document.querySelectorAll('[data-inst]').forEach((btn) => {
    const on = btn.getAttribute('data-inst') === state.inst;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  document.querySelectorAll('[data-tune]').forEach((btn) => {
    const on = btn.getAttribute('data-tune') === state.tuneKey;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  updateTuningSummary();
}

function switchInstrument(inst, announce) {
  if (!INST_INFO[inst]) return;
  state.inst = inst;
  audioEngine.applyInstrumentResonance(inst);
  refreshInstrumentChrome();
  if (announce) setStatus('已切换至' + INST_INFO[inst].name + ' · ' + INST_INFO[inst].desc);
}

function switchTuning(key, announce) {
  if (!GUZHENG_TUNINGS[key]) return;
  state.tuneKey = key;
  for (let i = 0; i < 21; i++) state.strings[i].bridgeXTgt = targetBridgeX(i);
  refreshInstrumentChrome();
  if (announce) setStatus('已调至 ' + GUZHENG_TUNINGS[key].label + ' · 雁柱按真实弦长自动移位');
}

function executePluck(opts) {
  const count = getActiveStringCount();
  const strIdx = Math.max(0, Math.min(count - 1, opts.strIdx | 0));
  const vel = Math.max(0.12, Math.min(1, opts.vel ?? state.velocity));
  const pos = Math.max(0.06, Math.min(0.5, opts.pos ?? (TECH_META[opts.tech] || TECH_META.tuo).bright));
  const tech = opts.tech || state.defaultTech;
  const freq = midiToFreq(midiOfString(strIdx));
  const harmonicNum = opts.harmonicNum || (tech === 'fan' ? 2 : 1);
  audioEngine.pluck({
    freq, velocity: vel, pluckPos: pos, inst: state.inst, strIdx, harmonicNum
  });
  const st = state.strings[strIdx];
  st.amp = Math.min(1, 0.35 + vel * 0.7);
  st.flash = 1;
  st.age = 0;
  st.pluckPos = pos;
  st.phase = Math.random() * 6.28;
  state.lastPluckedStr = strIdx;
  const g = state.geo;
  const px = getBridgeAbsX(strIdx) + (getNutAbsX() - getBridgeAbsX(strIdx)) * (0.35 + pos);
  const py = getStringY(strIdx);
  spawnParticles(px, py, 10, 42);
  state.ripples.push({ x: px, y: py, rad: 4, life: 1 });

  const midi = midiOfString(strIdx);
  const deg = degreeFromMidi(midi, GUZHENG_TUNINGS[state.tuneKey].tonicMidi);
  document.getElementById('hudNote').textContent = midiToName(midi) + ' ' + deg.name;
  document.getElementById('hudHz').textContent = freq.toFixed(1) + ' Hz';
  document.getElementById('hudTech').textContent = (TECH_META[tech] || TECH_META.tuo).cn + ' · ' + brightnessLabel(pos);

  if (opts.recordable !== false) recordPluckEvent({ strIdx, vel, pos, tech, harmonicNum });
  if (!opts.isAuto) onUserPluckForPractice(strIdx);
  audioEngine.pumpIfSilent();
}

function startTremolo(strIdx, pos, tech) {
  stopTremolo();
  const interval = tech === 'lun' ? 70 : 90;
  state.tremoloTimer = window.setInterval(() => {
    executePluck({ strIdx, vel: state.velocity * 0.86, pos, tech, recordable: true });
  }, interval);
}

function stopTremolo() {
  if (state.tremoloTimer) {
    clearInterval(state.tremoloTimer);
    state.tremoloTimer = 0;
  }
}

function buildTuneGrid() {
  const grid = document.getElementById('tuneGrid');
  grid.innerHTML = '';
  const count = getActiveStringCount();
  for (let i = 0; i < count; i++) {
    const cell = document.createElement('div');
    cell.className = 'tune-cell' + (state.inst === 'guzheng' && GREEN_INDICES_GZ.has(i) ? ' green' : '');
    const midi = midiOfString(i);
    cell.innerHTML = `<label><span>弦 ${i + 1} · ${midiToName(midi)}</span><span>${midiToFreq(midi).toFixed(1)} Hz</span></label>`;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '-100';
    input.max = '100';
    input.step = '1';
    input.value = String(state.fineOffsets[state.inst][i] || 0);
    input.addEventListener('input', () => {
      state.fineOffsets[state.inst][i] = Number(input.value);
      if (state.inst === 'guzheng') state.strings[i].bridgeXTgt = targetBridgeX(i);
      updateTuningSummary();
      const m = midiOfString(i);
      cell.querySelector('label').innerHTML =
        `<span>弦 ${i + 1} · ${midiToName(m)}</span><span>${midiToFreq(m).toFixed(1)} Hz</span>`;
    });
    cell.appendChild(input);
    grid.appendChild(cell);
  }
}

function bindUI() {
  document.getElementById('btnAudio').addEventListener('click', async () => {
    if (audioEngine.ctx && audioEngine.ctx.state === 'running' && !audioEngine.muted && audioEngine.unlocked) {
      audioEngine.setMuted(true);
      return;
    }
    audioEngine.setMuted(false);
    audioEngine.ensureAudio();
    if (audioEngine.ctx && audioEngine.ctx.state === 'suspended') await audioEngine.ctx.resume();
    audioEngine.unlocked = audioEngine.ctx && audioEngine.ctx.state === 'running';
    updateAudioUI();
  });

  document.getElementById('unlockBanner').addEventListener('click', async () => {
    audioEngine.ensureAudio();
    if (audioEngine.ctx && audioEngine.ctx.state === 'suspended') await audioEngine.ctx.resume();
    hideUnlockBanner();
    executePluck({ strIdx: 10, vel: 0.8, pos: 0.28, tech: 'tuo', recordable: false });
    updateAudioUI();
  });

  document.querySelectorAll('[data-inst]').forEach((btn) => {
    btn.addEventListener('click', () => switchInstrument(btn.getAttribute('data-inst'), true));
  });
  document.querySelectorAll('[data-tune]').forEach((btn) => {
    btn.addEventListener('click', () => switchTuning(btn.getAttribute('data-tune'), true));
  });

  document.getElementById('velRange').addEventListener('input', (e) => {
    state.velocity = Number(e.target.value);
    document.getElementById('velVal').textContent = Math.round(state.velocity * 100) + '%';
  });
  document.getElementById('tempoRange').addEventListener('input', (e) => {
    state.tempo = Number(e.target.value);
    document.getElementById('tempoVal').textContent = state.tempo.toFixed(1) + '×';
  });
  document.getElementById('techSelect').addEventListener('change', (e) => {
    state.defaultTech = e.target.value;
    setStatus('默认技法已切换为「' + (TECH_META[state.defaultTech] || TECH_META.tuo).cn + '」');
  });
  document.getElementById('btnLunzhi').addEventListener('click', () => {
    state.lunzhi = !state.lunzhi;
    document.getElementById('btnLunzhi').setAttribute('aria-pressed', state.lunzhi ? 'true' : 'false');
    setStatus(state.lunzhi ? '轮指已启用' : '轮指已关闭');
  });

  document.getElementById('songSelect').addEventListener('change', (e) => {
    selectScore(Number(e.target.value), true);
  });
  document.getElementById('btnPlay').addEventListener('click', toggleScorePlay);
  document.getElementById('btnStop').addEventListener('click', stopScorePlay);
  document.getElementById('btnPractice').addEventListener('click', startPractice);
  document.getElementById('btnLoop').addEventListener('click', () => {
    state.loopScore = !state.loopScore;
    state.loopRec = state.loopScore;
    updatePlayButtons();
  });

  document.getElementById('btnRec').addEventListener('click', () => {
    if (state.recording) stopRecording();
    else startRecording();
  });
  document.getElementById('btnPlayRec').addEventListener('click', startReplay);
  document.getElementById('btnPauseRec').addEventListener('click', pauseReplay);
  document.getElementById('btnClearRec').addEventListener('click', clearRecording);

  document.querySelectorAll('[data-scoremode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-scoremode]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('scrollPanel').setAttribute('data-mode', btn.getAttribute('data-scoremode'));
    });
  });

  document.getElementById('btnTuneModal').addEventListener('click', () => {
    buildTuneGrid();
    document.getElementById('tuneDialog').showModal();
  });
  document.getElementById('btnResetTune').addEventListener('click', () => {
    state.fineOffsets[state.inst].fill(0);
    for (let i = 0; i < 21; i++) state.strings[i].bridgeXTgt = targetBridgeX(i);
    buildTuneGrid();
    updateTuningSummary();
    document.getElementById('tuneNotice').textContent = '全部雁柱已归零复位';
  });
  document.getElementById('btnEditorModal').addEventListener('click', () => {
    document.getElementById('jsonArea').value = buildSnapshotJSON();
    document.getElementById('editorDialog').showModal();
  });
  document.getElementById('btnHelpModal').addEventListener('click', () => {
    document.getElementById('helpDialog').showModal();
  });
  document.getElementById('btnQuickExport').addEventListener('click', () => {
    document.getElementById('jsonArea').value = buildSnapshotJSON();
    document.getElementById('editorDialog').showModal();
  });
  document.getElementById('btnJsonGen').addEventListener('click', () => {
    document.getElementById('jsonArea').value = buildSnapshotJSON();
    document.getElementById('editorNotice').textContent = '已生成当前曲谱与录制快照';
  });
  document.getElementById('btnJsonCopy').addEventListener('click', async () => {
    const text = document.getElementById('jsonArea').value || buildSnapshotJSON();
    try {
      await navigator.clipboard.writeText(text);
      document.getElementById('editorNotice').textContent = '快照已复制到剪贴板';
    } catch (_) {
      document.getElementById('editorNotice').textContent = '请手动复制文本框内容';
    }
  });
  document.getElementById('btnJsonDownload').addEventListener('click', () => {
    const blob = new Blob([buildSnapshotJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = (getCurrentScore().title || 'guzheng-score') + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });
  document.getElementById('btnJsonImport').addEventListener('click', () => {
    const raw = document.getElementById('jsonArea').value.trim();
    const notice = document.getElementById('editorNotice');
    if (!raw) {
      notice.className = 'dlg-notice err';
      notice.textContent = '请先粘贴快照 JSON 文本';
      return;
    }
    try {
      importSnapshot(raw);
      notice.className = 'dlg-notice';
      notice.textContent = '导入成功，音色、调弦与录制已还原';
    } catch (err) {
      notice.className = 'dlg-notice err';
      notice.textContent = 'JSON 解析失败：' + err.message;
    }
  });

  document.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'Shift') { state.shiftDown = true; return; }
    if (e.code === 'Space') {
      e.preventDefault();
      toggleScorePlay();
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const s = state.lastPluckedStr;
      const cents = e.key === 'ArrowUp' ? 160 : 80;
      state.strings[s].targetBendCents = cents;
      audioEngine.setStringBend(s, cents, 24);
      document.getElementById('hudBend').textContent = '+' + cents + '¢';
      return;
    }
    const k = e.key.toLowerCase();
    if (k in KEY_TO_GZ_STR && !e.repeat) {
      audioEngine.ensureAudio();
      hideUnlockBanner();
      let sIdx = KEY_TO_GZ_STR[k];
      const maxS = getActiveStringCount();
      if (sIdx >= maxS) sIdx = sIdx % maxS;
      executePluck({
        strIdx: sIdx,
        vel: state.velocity,
        pos: 0.28,
        tech: state.shiftDown ? (state.inst === 'pipa' ? 'lun' : 'yao') : state.defaultTech,
        recordable: true
      });
    }
  });
  document.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') state.shiftDown = false;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const s = state.lastPluckedStr;
      audioEngine.setStringBend(s, 0, 0);
      document.getElementById('hudBend').textContent = '0¢';
    }
  });
}

function animate(now) {
  const dt = 1 / 60;
  for (let i = 0; i < 21; i++) {
    const s = state.strings[i];
    s.bridgeXCur += (s.bridgeXTgt - s.bridgeXCur) * 0.12;
    s.amp *= 0.965;
    s.flash *= 0.90;
    s.age += dt;
  }
  audioEngine.pumpIfSilent();
  tickScore(now);
  tickReplay(now);
  if (state.recording) updateRecUI();
  document.getElementById('hudVoices').textContent = '声部 ' + audioEngine.activeCount + '/24';
  document.getElementById('hudEnergyBar').style.width = Math.min(100, audioEngine.rmsEnergy * 280) + '%';
  renderStage(now);
  requestAnimationFrame(animate);
}

window.__GUZHENG__ = {
  getAudioState() {
    if (!audioEngine.ctx) return 'none';
    return audioEngine.ctx.state;
  },
  isEngineReady() {
    return Boolean(audioEngine.ctx && audioEngine.scriptNode);
  },
  isAnalyserReady() {
    return Boolean(audioEngine.analyser);
  },
  async unlockAudio() {
    audioEngine.ensureAudio();
    if (audioEngine.ctx && audioEngine.ctx.state === 'suspended') await audioEngine.ctx.resume();
    audioEngine.unlocked = Boolean(audioEngine.ctx && audioEngine.ctx.state === 'running');
    updateAudioUI();
    return audioEngine.unlocked;
  },
  getInstrument() { return state.inst; },
  setInstrument(inst) { switchInstrument(inst, false); },
  getTuneKey() { return state.tuneKey; },
  setTuneKey(key) { switchTuning(key, false); },
  getBuiltinTitles() { return BUILTIN_SCORES.map((s) => s.title); },
  getScoreTitle() { return getCurrentScore().title; },
  pluck(strIdx, opts = {}) {
    executePluck({
      strIdx,
      vel: opts.velocity ?? 0.75,
      pos: opts.pluckPos ?? 0.28,
      tech: opts.tech ?? 'tuo',
      recordable: opts.recordable !== false,
      isAuto: Boolean(opts.isAuto)
    });
    audioEngine.pumpIfSilent();
  },
  pumpAudio() { audioEngine.pumpIfSilent(); },
  getTotalPlucks() { return audioEngine.totalPlucks; },
  getMaxStringAmp() { return Math.max(...state.strings.map((s) => s.amp)); },
  getBridgeX(strIdx) { return state.strings[strIdx]?.bridgeXCur ?? 0; },
  getRecEventCount() { return state.recEvents.length; },
  startRecording() { startRecording(); },
  stopRecording() { stopRecording(); },
  isRecording() { return Boolean(state.recording); },
  exportSnapshot() { return buildSnapshotJSON(); },
  importSnapshot(jsonText) { return importSnapshot(jsonText); },
  getState() {
    return {
      inst: state.inst,
      tuneKey: state.tuneKey,
      scoreTitle: getCurrentScore().title,
      playing: state.playing,
      activeVoices: audioEngine.activeCount,
      totalPlucks: audioEngine.totalPlucks,
      rmsEnergy: Number(audioEngine.rmsEnergy.toFixed(5)),
      audioUnlocked: audioEngine.unlocked,
      recEvents: state.recEvents.length,
      maxStringAmp: Number(Math.max(...state.strings.map((s) => s.amp)).toFixed(4))
    };
  },
  getStringPoint(strIdx, zone = 'pluck') {
    const rect = stageCanvas.getBoundingClientRect();
    const g = state.geo;
    const y = rect.top + getStringY(strIdx);
    let x;
    if (state.inst === 'guzheng') {
      const bX = g.innerX + state.strings[strIdx].bridgeXCur * g.innerW;
      const headX = g.innerX + g.innerW * 0.93;
      x = rect.left + (zone === 'bend' ? g.innerX + (bX - g.innerX) * 0.45 : bX + (headX - bX) * 0.62);
    } else if (state.inst === 'guqin') {
      x = rect.left + g.innerX + g.innerW * (zone === 'bend' ? 0.14 : 0.72);
    } else {
      x = rect.left + (zone === 'fret' ? getPipaFretX(5) : g.innerX + g.innerW * 0.74);
    }
    return { x, y };
  }
};

for (let i = 0; i < 21; i++) {
  const x = targetBridgeX(i);
  state.strings[i].bridgeXCur = x;
  state.strings[i].bridgeXTgt = x;
}

bindStageEvents();
bindUI();
resizeStage();
refreshInstrumentChrome();
populateSongSelect();
selectScore(0, false);
renderScoreScroll();
updateRecUI();
updateAudioUI();
requestAnimationFrame(animate);
