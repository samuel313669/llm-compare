function getCurrentScore() {
  return state.allScores[state.scoreIdx] || BUILTIN_SCORES[0];
}

function populateSongSelect() {
  const sel = document.getElementById('songSelect');
  sel.innerHTML = '';
  state.allScores.forEach((sc, i) => {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = sc.title;
    sel.appendChild(opt);
  });
  sel.value = String(state.scoreIdx);
}

function jianpuText(note, score) {
  const strIdx = Math.max(0, Math.min(20, note.s - 1));
  const midi = GUZHENG_TUNINGS[score.key] ? GUZHENG_TUNINGS[score.key].midis[strIdx] : 62;
  const tonic = GUZHENG_TUNINGS[score.key] ? GUZHENG_TUNINGS[score.key].tonicMidi : 62;
  const d = degreeFromMidi(midi, tonic);
  let marks = d.deg;
  if (d.oct > 0) marks += '·'.repeat(Math.min(2, d.oct));
  if (d.oct < 0) marks = '·'.repeat(Math.min(2, -d.oct)) + marks;
  return marks;
}

function renderScoreScroll() {
  const score = getCurrentScore();
  const track = document.getElementById('scrollTrack');
  document.getElementById('scoreTitle').textContent = score.title;
  document.getElementById('scoreMeta').textContent =
    `${score.meta} · 1=${score.key} · ♩=${score.bpm}`;
  track.innerHTML = '';
  score.notes.forEach((n, idx) => {
    const col = document.createElement('div');
    col.className = 'note-col' + (idx === state.noteCursor ? ' current' : '');
    col.dataset.idx = String(idx);
    const barNo = Math.floor(n.b / score.timeSig) + 1;
    const tech = TECH_META[n.t] || TECH_META.tuo;
    col.innerHTML =
      `<span class="bar-no">${barNo}</span>` +
      `<span class="jianzi">${tech.jianzi}${n.s}</span>` +
      `<span class="jianpu">${jianpuText(n, score)}</span>` +
      `<span class="tech-cn">${tech.cn}</span>`;
    col.title = `第 ${barNo} 小节 · 弦 ${n.s} · ${tech.cn}`;
    col.addEventListener('click', () => {
      state.noteCursor = idx;
      state.playBeat = n.b;
      renderScoreScroll();
    });
    track.appendChild(col);
  });
  const cur = track.querySelector('.note-col.current');
  if (cur) cur.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  document.getElementById('progressPill').textContent =
    `${Math.min(score.notes.length, state.noteCursor)} / ${score.notes.length}`;
}

function selectScore(idx, announce) {
  state.scoreIdx = Math.max(0, Math.min(state.allScores.length - 1, idx));
  const sc = getCurrentScore();
  state.noteCursor = 0;
  state.playBeat = 0;
  state.playing = false;
  if (sc.key && GUZHENG_TUNINGS[sc.key]) switchTuning(sc.key, false);
  if (sc.recommendedInst) switchInstrument(sc.recommendedInst, false);
  populateSongSelect();
  renderScoreScroll();
  updatePlayButtons();
  if (announce) setStatus('已载入《' + sc.title + '》');
}

function updatePlayButtons() {
  document.getElementById('btnPlay').textContent = state.playing && !state.practice ? '❚❚ 示范' : '▶ 示范';
  document.getElementById('btnPractice').setAttribute('aria-pressed', state.practice ? 'true' : 'false');
  document.getElementById('btnLoop').setAttribute('aria-pressed', state.loopScore ? 'true' : 'false');
  document.getElementById('practiceBadge').textContent = state.practice ? '跟弹等待中' : '';
}

function toggleScorePlay() {
  if (state.practice) {
    state.practice = false;
    state.playing = false;
  }
  state.playing = !state.playing;
  if (state.playing) {
    audioEngine.ensureAudio();
    hideUnlockBanner();
    state.lastPlayTs = performance.now();
    setStatus('示范演奏中 · 《' + getCurrentScore().title + '》');
  } else {
    setStatus('示范已暂停');
  }
  updatePlayButtons();
}

function stopScorePlay() {
  state.playing = false;
  state.practice = false;
  state.playBeat = 0;
  state.noteCursor = 0;
  state.practiceTarget = -1;
  renderScoreScroll();
  updatePlayButtons();
  setStatus('已归位');
}

function startPractice() {
  state.practice = !state.practice;
  state.playing = state.practice;
  state.noteCursor = 0;
  state.playBeat = 0;
  if (state.practice) {
    audioEngine.ensureAudio();
    hideUnlockBanner();
    armPracticeTarget();
    setStatus('跟弹模式：弹对高亮琴弦后推进');
  } else {
    state.practiceTarget = -1;
    setStatus('已退出跟弹');
  }
  renderScoreScroll();
  updatePlayButtons();
}

function armPracticeTarget() {
  const score = getCurrentScore();
  const n = score.notes[state.noteCursor];
  if (!n) {
    state.practiceTarget = -1;
    state.playing = false;
    state.practice = false;
    updatePlayButtons();
    setStatus('跟弹完成');
    return;
  }
  state.practiceTarget = Math.max(0, Math.min(getActiveStringCount() - 1, n.s - 1));
  state.playBeat = n.b;
  const hint = (n.t === 'rou' || n.t === 'hua') ? ' · 左手按揉' : '';
  document.getElementById('practiceBadge').textContent = '请弹弦 ' + n.s + hint;
}

function advanceScoreNotes() {
  const score = getCurrentScore();
  while (state.noteCursor < score.notes.length && score.notes[state.noteCursor].b <= state.playBeat + 0.001) {
    const n = score.notes[state.noteCursor];
    const strIdx = Math.max(0, Math.min(getActiveStringCount() - 1, n.s - 1));
    executePluck({
      strIdx,
      vel: n.v,
      pos: n.p,
      tech: n.t,
      harmonicNum: n.t === 'fan' ? 2 : 1,
      recordable: false,
      isAuto: true
    });
    if (n.bend) {
      audioEngine.setStringBend(strIdx, n.bend, n.t === 'rou' ? 22 : 0);
      setTimeout(() => audioEngine.setStringBend(strIdx, 0, 0), 280);
    }
    state.noteCursor++;
  }
  renderScoreScroll();
  if (state.noteCursor >= score.notes.length) {
    if (state.loopScore) {
      state.noteCursor = 0;
      state.playBeat = 0;
    } else {
      state.playing = false;
      updatePlayButtons();
      setStatus('示范结束');
    }
  }
}

function tickScore(now) {
  if (!state.playing || state.practice) return;
  const score = getCurrentScore();
  const dt = (now - state.lastPlayTs) / 1000;
  state.lastPlayTs = now;
  state.playBeat += dt * (score.bpm / 60) * state.tempo;
  advanceScoreNotes();
}

function onUserPluckForPractice(strIdx) {
  if (!state.practice) return;
  if (strIdx === state.practiceTarget) {
    state.noteCursor++;
    armPracticeTarget();
    renderScoreScroll();
  }
}
