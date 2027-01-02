function startRecording() {
  state.recording = true;
  state.recEvents = [];
  state.recBend = [];
  state.recStartTs = performance.now();
  state.recDurationMs = 0;
  state.replaying = false;
  updateRecUI();
  setStatus('正在录制演奏事件与揉弦曲线');
}

function stopRecording() {
  if (!state.recording) return;
  state.recording = false;
  state.recDurationMs = Math.round(performance.now() - state.recStartTs);
  updateRecUI();
  setStatus('录制完成 · ' + (state.recDurationMs / 1000).toFixed(1) + 's');
}

function clearRecording() {
  stopReplay();
  state.recording = false;
  state.recEvents = [];
  state.recBend = [];
  state.recDurationMs = 0;
  updateRecUI();
  setStatus('录制已清空');
}

function recordPluckEvent(evt) {
  if (!state.recording) return;
  state.recEvents.push({
    t: Math.round(performance.now() - state.recStartTs),
    str: evt.strIdx,
    v: evt.vel,
    p: evt.pos,
    tech: evt.tech,
    inst: state.inst,
    harmonicNum: evt.harmonicNum || 1
  });
  updateRecUI();
}

function recordBendSample(strIdx, cents, vib) {
  if (!state.recording) return;
  state.recBend.push({
    t: Math.round(performance.now() - state.recStartTs),
    str: strIdx,
    cents,
    vib
  });
}

function updateRecUI() {
  const btn = document.getElementById('btnRec');
  btn.setAttribute('aria-pressed', state.recording ? 'true' : 'false');
  document.getElementById('recLbl').textContent = state.recording ? '停止' : '录制';
  const liveMs = state.recording ? (performance.now() - state.recStartTs) : state.recDurationMs;
  document.getElementById('recMeta').textContent =
    (liveMs / 1000).toFixed(1) + 's · ' + state.recEvents.length + '音';
}

function buildSnapshotObject() {
  const score = getCurrentScore();
  return {
    format: 'guzheng-physics-snapshot-v1',
    instrument: state.inst,
    tuning: state.tuneKey,
    score: {
      title: score.title,
      meta: score.meta,
      key: score.key,
      bpm: score.bpm,
      timeSig: score.timeSig,
      notes: score.notes
    },
    recording: {
      durationMs: state.recDurationMs,
      events: state.recEvents,
      bend: state.recBend
    }
  };
}

function buildSnapshotJSON() {
  return JSON.stringify(buildSnapshotObject(), null, 2);
}

function importSnapshot(jsonText) {
  const obj = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
  if (obj.instrument) switchInstrument(obj.instrument, false);
  if (obj.tuning) switchTuning(obj.tuning, false);
  if (obj.recording && Array.isArray(obj.recording.events)) {
    state.recEvents = obj.recording.events;
    state.recBend = Array.isArray(obj.recording.bend) ? obj.recording.bend : [];
    state.recDurationMs = Number(obj.recording.durationMs) || 0;
    updateRecUI();
  }
  return true;
}

function startReplay() {
  if (!state.recEvents.length) {
    setStatus('暂无录制可回放');
    return;
  }
  audioEngine.ensureAudio();
  hideUnlockBanner();
  state.replaying = true;
  state.replayPaused = false;
  state.replayStartTs = performance.now();
  state.replayIdx = 0;
  state.replayBendIdx = 0;
  setStatus('正在回放录制');
}

function pauseReplay() {
  if (!state.replaying) return;
  state.replayPaused = !state.replayPaused;
  if (!state.replayPaused) {
    state.replayStartTs = performance.now() - state.replayElapsed;
  }
  setStatus(state.replayPaused ? '回放已暂停' : '继续回放');
}

function stopReplay() {
  state.replaying = false;
  state.replayPaused = false;
}

function tickReplay(now) {
  if (!state.replaying || state.replayPaused) return;
  state.replayElapsed = now - state.replayStartTs;
  while (state.replayIdx < state.recEvents.length && state.recEvents[state.replayIdx].t <= state.replayElapsed) {
    const e = state.recEvents[state.replayIdx++];
    if (e.inst && e.inst !== state.inst) switchInstrument(e.inst, false);
    executePluck({
      strIdx: e.str,
      vel: e.v,
      pos: e.p,
      tech: e.tech || 'tuo',
      harmonicNum: e.harmonicNum || 1,
      recordable: false,
      isAuto: true
    });
  }
  while (state.replayBendIdx < state.recBend.length && state.recBend[state.replayBendIdx].t <= state.replayElapsed) {
    const b = state.recBend[state.replayBendIdx++];
    audioEngine.setStringBend(b.str, b.cents, b.vib || 0);
  }
  if (state.replayIdx >= state.recEvents.length && state.replayElapsed > state.recDurationMs + 80) {
    if (state.loopRec) {
      state.replayStartTs = now;
      state.replayIdx = 0;
      state.replayBendIdx = 0;
    } else {
      stopReplay();
      setStatus('回放结束');
    }
  }
}
