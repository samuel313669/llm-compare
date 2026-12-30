import {
  LANE_KEYS,
  LANE_LABELS,
  LANE_COUNT,
  SONGS,
  SCROLL_SPEED_MIN,
  SCROLL_SPEED_MAX,
  OFFSET_MIN,
  OFFSET_MAX,
} from './constants.js';
import { getSongTimeMs } from './audioClock.js';
import { getChart } from './charts.js';
import { PulseBeatSynth } from './synth.js';
import {
  drawLanes,
  drawNoteBlock,
  visibleNotes,
  noteHeadProgress,
  noteTailProgress,
  laneRectAtProgress,
  hitLineY,
} from './renderer.js';
import { GameplayEngine, accuracyPercent, letterGrade } from './gameplay.js';
import { saveBestScore, loadBestScore } from './storage.js';

const $ = (sel) => document.querySelector(sel);

const canvas = /** @type {HTMLCanvasElement} */ ($('#game'));
const ctx = canvas.getContext('2d');

const state = {
  screen: 'menu',
  songId: SONGS[0].id,
  scrollSpeed: 1.2,
  offsetMs: 0,
  autoplay: false,
  paused: false,
  audioCtx: null,
  synth: null,
  songStartTime: 0,
  chart: null,
  engine: null,
  laneGlow: [0, 0, 0, 0],
  bursts: [],
  comboPulse: 0,
  lastJudge: null,
  keysDown: new Set(),
};

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function showScreen(name) {
  state.screen = name;
  document.querySelectorAll('[data-screen]').forEach((el) => {
    el.classList.toggle('hidden', el.getAttribute('data-screen') !== name);
  });
}

async function ensureAudio() {
  if (!state.audioCtx) {
    state.audioCtx = new AudioContext();
    state.synth = new PulseBeatSynth(state.audioCtx);
  }
  if (state.audioCtx.state === 'suspended') await state.audioCtx.resume();
}

function startSong(songId) {
  const chart = getChart(songId);
  state.chart = chart;
  state.engine = new GameplayEngine(chart.notes);
  state.songId = songId;
  state.paused = false;
  state.bursts = [];
  state.laneGlow = [0, 0, 0, 0];
  ensureAudio().then(() => {
    state.synth.clearScheduled();
    const leadIn = 0.6;
    state.songStartTime = state.audioCtx.currentTime + leadIn;
    state.synth.scheduleSong(chart.audio, state.songStartTime);
    showScreen('play');
    $('#song-title').textContent = `${chart.meta.title} · ${chart.meta.subtitle}`;
    $('#hud-score').textContent = '0';
    $('#hud-combo').textContent = '0';
    $('#pause-btn').textContent = '暂停';
  });
}

function endSong() {
  if (!state.engine || !state.chart) return;
  const stats = state.engine.stats;
  const fc = state.engine.stats.miss === 0;
  const grade = letterGrade(stats, fc);
  const acc = accuracyPercent(stats);
  saveBestScore(state.songId, stats.score);
  $('#res-score').textContent = String(stats.score);
  $('#res-acc').textContent = `${acc}%`;
  $('#res-combo').textContent = String(stats.maxCombo);
  $('#res-perfect').textContent = String(stats.perfect);
  $('#res-great').textContent = String(stats.great);
  $('#res-good').textContent = String(stats.good);
  $('#res-miss').textContent = String(stats.miss);
  $('#res-grade').textContent = grade;
  $('#res-fc').classList.toggle('hidden', !fc);
  const best = loadBestScore(state.songId);
  $('#res-best').textContent = String(best);
  showScreen('result');
}

function spawnBurst(lane, kind) {
  const colors = {
    PERFECT: '#ffd700',
    GREAT: '#00e5ff',
    GOOD: '#4cff91',
    MISS: '#ff3355',
  };
  state.bursts.push({
    lane,
    color: colors[kind] || '#fff',
    t: performance.now(),
    kind,
  });
  state.lastJudge = { kind, t: performance.now() };
}

function onLanePress(lane) {
  if (state.screen !== 'play' || state.paused || !state.engine) return;
  const nowMs = getSongTimeMs(state.audioCtx, state.songStartTime, state.offsetMs);
  state.laneGlow[lane] = 1;
  if (state.autoplay) return;
  const res = state.engine.tryHit(lane, nowMs);
  if (res) {
    spawnBurst(lane, res.judgment);
    if (res.judgment !== 'MISS') state.synth.playKeyHit(lane);
    else state.synth.playMissHint();
    if (state.keysDown.has(lane) && res.state.note.type === 'hold') {
      /* hold continues while key down */
    }
  }
}

function onLaneRelease(lane) {
  if (!state.engine || state.autoplay) return;
  const nowMs = getSongTimeMs(state.audioCtx, state.songStartTime, state.offsetMs);
  const j = state.engine.releaseHold(lane, nowMs);
  if (j === 'MISS') spawnBurst(lane, 'MISS');
}

function bindInput() {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const idx = LANE_KEYS.indexOf(e.key.toLowerCase());
    if (idx >= 0) {
      e.preventDefault();
      state.keysDown.add(idx);
      onLanePress(idx);
    }
    if (e.key === 'Escape' && state.screen === 'play') togglePause();
  });
  window.addEventListener('keyup', (e) => {
    const idx = LANE_KEYS.indexOf(e.key.toLowerCase());
    if (idx >= 0) {
      state.keysDown.delete(idx);
      onLaneRelease(idx);
    }
  });
  canvas.addEventListener('pointerdown', (e) => {
    const lane = laneFromPointer(e.offsetX, e.offsetY);
    if (lane != null) {
      state.keysDown.add(lane);
      onLanePress(lane);
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    const lane = laneFromPointer(e.offsetX, e.offsetY);
    if (lane != null) {
      state.keysDown.delete(lane);
      onLaneRelease(lane);
    }
  });
}

function laneFromPointer(x, y) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (y < hitLineY(h) - 40) return null;
  for (let lane = 0; lane < LANE_COUNT; lane++) {
    const r = laneRectAtProgress(w, h, lane, 0);
    if (x >= r.x && x <= r.x + r.w) return lane;
  }
  return null;
}

function togglePause() {
  if (state.screen !== 'play') return;
  state.paused = !state.paused;
  if (state.paused) {
    state.pauseAt = state.audioCtx.currentTime;
    state.pauseSongMs = getSongTimeMs(state.audioCtx, state.songStartTime, state.offsetMs);
    state.audioCtx.suspend();
    $('#pause-btn').textContent = '继续';
  } else {
    const gap = state.audioCtx.currentTime - state.pauseAt;
    state.songStartTime += gap;
    state.audioCtx.resume();
    $('#pause-btn').textContent = '暂停';
  }
}

function drawFrame() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  ctx.clearRect(0, 0, w, h);
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0a0218');
  bg.addColorStop(1, '#12082a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (state.screen === 'menu') {
    drawMenuBackdrop(w, h);
    return;
  }
  if (state.screen !== 'play' || !state.chart || !state.engine) return;

  const nowMs = state.paused
    ? state.pauseSongMs ?? 0
    : getSongTimeMs(state.audioCtx, state.songStartTime, state.offsetMs);

  if (state.autoplay && !state.paused) state.engine.autoplayTick(nowMs);
  state.engine.updateHolds(nowMs);
  state.engine.updateMisses(nowMs);
  state.synth.pump(state.songStartTime);

  if (state.engine.stats.combo >= 50) {
    const wave = 0.08 + Math.sin(nowMs * 0.008) * 0.04;
    ctx.fillStyle = `rgba(120,0,255,${wave})`;
    ctx.fillRect(0, 0, w, h);
  }

  drawLanes(ctx, w, h);

  const pending = state.engine.noteStates
    .filter((s) => s.status === 'pending' || s.status === 'active_hold')
    .map((s) => s.note);
  const vis = visibleNotes(pending, nowMs, state.scrollSpeed);
  for (const note of vis) {
    const hp = noteHeadProgress(note, nowMs, state.scrollSpeed);
    const tp = note.type === 'hold' ? noteTailProgress(note, nowMs, state.scrollSpeed) : null;
    drawNoteBlock(ctx, w, h, note.lane, hp, tp, note.type);
  }

  for (let i = 0; i < LANE_COUNT; i++) {
    if (state.laneGlow[i] > 0.01) {
      const r = laneRectAtProgress(w, h, i, 0);
      const g = ctx.createLinearGradient(r.x, hitLineY(h), r.x, hitLineY(h) - 120);
      g.addColorStop(0, `hsla(${180 + i * 50},100%,60%,${state.laneGlow[i]})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(r.x, hitLineY(h) - 120, r.w, 120);
      state.laneGlow[i] *= 0.88;
    }
  }

  const now = performance.now();
  state.bursts = state.bursts.filter((b) => now - b.t < 600);
  for (const b of state.bursts) {
    const age = (now - b.t) / 600;
    const r = laneRectAtProgress(w, h, b.lane, 0);
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 1 - age;
    ctx.beginPath();
    ctx.arc(r.x + r.w / 2, hitLineY(h), 20 + age * 80, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  $('#hud-score').textContent = String(state.engine.stats.score);
  const combo = state.engine.stats.combo;
  $('#hud-combo').textContent = String(combo);
  const comboEl = $('#combo-pop');
  comboEl.textContent = combo > 0 ? String(combo) : '';
  comboEl.style.transform = `scale(${1 + Math.min(combo, 99) * 0.003})`;

  if (state.lastJudge && now - state.lastJudge.t < 400) {
    $('#judge-flash').textContent = state.lastJudge.kind;
    $('#judge-flash').style.opacity = String(1 - (now - state.lastJudge.t) / 400);
  } else {
    $('#judge-flash').textContent = '';
  }

  const endMs = state.chart.meta.duration * 1000;
  if (nowMs > endMs + 500 && state.screen === 'play') endSong();
}

function drawMenuBackdrop(w, h) {
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect((w / 6) * i, h * 0.3, w / 6 - 4, 4);
  }
}

function loop() {
  drawFrame();
  requestAnimationFrame(loop);
}

function initUI() {
  const list = $('#song-list');
  SONGS.forEach((s) => {
    const btn = document.createElement('button');
    btn.className = 'song-card';
    btn.innerHTML = `<span class="lv">Lv.${s.level}</span><strong>${s.title}</strong><small>${s.subtitle}</small><span class="best">BEST ${loadBestScore(s.id)}</span>`;
    btn.addEventListener('click', () => startSong(s.id));
    list.appendChild(btn);
  });

  $('#speed').min = String(SCROLL_SPEED_MIN);
  $('#speed').max = String(SCROLL_SPEED_MAX);
  $('#speed').value = String(state.scrollSpeed);
  $('#speed-val').textContent = `${state.scrollSpeed.toFixed(1)}x`;
  $('#speed').addEventListener('input', (e) => {
    state.scrollSpeed = parseFloat(/** @type {HTMLInputElement} */ (e.target).value);
    $('#speed-val').textContent = `${state.scrollSpeed.toFixed(1)}x`;
  });

  $('#offset').min = String(OFFSET_MIN);
  $('#offset').max = String(OFFSET_MAX);
  $('#offset').value = String(state.offsetMs);
  $('#offset-val').textContent = `${state.offsetMs}ms`;
  $('#offset').addEventListener('input', (e) => {
    state.offsetMs = parseInt(/** @type {HTMLInputElement} */ (e.target).value, 10);
    $('#offset-val').textContent = `${state.offsetMs}ms`;
  });

  $('#autoplay').addEventListener('change', (e) => {
    state.autoplay = /** @type {HTMLInputElement} */ (e.target).checked;
  });

  $('#pause-btn').addEventListener('click', togglePause);
  $('#quit-btn').addEventListener('click', () => {
    state.audioCtx?.suspend();
    showScreen('menu');
  });
  $('#again-btn').addEventListener('click', () => startSong(state.songId));
  $('#menu-btn').addEventListener('click', () => showScreen('menu'));

  const hints = $('#lane-hints');
  LANE_LABELS.forEach((lab, i) => {
    const span = document.createElement('span');
    span.textContent = lab;
    span.className = 'key-cap';
    span.setAttribute('data-lane', String(i));
    hints.appendChild(span);
  });
}

window.addEventListener('resize', resize);
resize();
bindInput();
initUI();
showScreen('menu');
requestAnimationFrame(loop);