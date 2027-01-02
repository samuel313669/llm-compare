/* ==========================================================================
   相机与轨道控制
   ========================================================================== */
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.enablePan = false;
controls.rotateSpeed = 0.55;
controls.zoomSpeed = 0.7;
controls.minDistance = 5.0;
controls.maxDistance = 26;
controls.minPolarAngle = 0.18;
controls.maxPolarAngle = 1.48;

function defaultCameraPose() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  if (aspect < 0.78) {
    // 竖屏：远一点 + 更广视角，并把 3D 主体上移到控制面板上方
    return { pos: new THREE.Vector3(8.7, 11.05, 21.6), target: new THREE.Vector3(-0.05, 0.9, -0.1) };
  }
  if (aspect < 1.24) {
    return { pos: new THREE.Vector3(8.7, 8.0, 14.4), target: new THREE.Vector3(0.0, 1.2, 0.0) };
  }
  return { pos: new THREE.Vector3(8.8, 7.0, 12.3), target: new THREE.Vector3(0.0, 1.22, 0.06) };
}

function applyCameraLens() {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  const aspect = w / h;
  const portrait = aspect < 0.78;
  camera.fov = portrait ? 52 : 35;
  camera.aspect = aspect;
  if (portrait) camera.setViewOffset(w, h, 0, Math.round(h * 0.19), w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}

let viewTween = null;
let userOrbited = false;
controls.addEventListener('start', () => { userOrbited = true; viewTween = null; });

function resetView(immediate = false) {
  const pose = defaultCameraPose();
  applyCameraLens();
  if (immediate) {
    camera.position.copy(pose.pos);
    controls.target.copy(pose.target);
    controls.update();
    viewTween = null;
    return;
  }
  viewTween = {
    t: 0,
    duration: 0.95,
    fromPos: camera.position.clone(),
    fromTarget: controls.target.clone(),
    toPos: pose.pos,
    toTarget: pose.target,
  };
  userOrbited = false;
}
resetView(true);

/* ==========================================================================
   唱臂几何与状态机
   ========================================================================== */
const centerToPivot = {
  x: ARM_PIVOT.x - PLATTER_CENTER.x,
  z: ARM_PIVOT.z - PLATTER_CENTER.z,
};
const PIVOT_DIST = Math.hypot(centerToPivot.x, centerToPivot.z);
const PIVOT_DIR = { x: centerToPivot.x / PIVOT_DIST, z: centerToPivot.z / PIVOT_DIST };

function nearestYaw(target, reference) {
  let d = target - reference;
  d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return reference + d;
}

function yawForTarget(tx, tz) {
  const vx = tx - ARM_PIVOT.x;
  const vz = tz - ARM_PIVOT.z;
  return Math.atan2(-vz, vx) + ARM_PHI;
}

function grooveTarget(progress) {
  const p = clamp(progress, 0, 1);
  const r = lerp(GROOVE_OUTER_R, GROOVE_INNER_R, p);
  const cosA = clamp((PIVOT_DIST * PIVOT_DIST + r * r - ARM_LENGTH * ARM_LENGTH) / (2 * PIVOT_DIST * r), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const tx = PLATTER_CENTER.x + r * (cosA * PIVOT_DIR.x + sinA * PIVOT_DIR.z);
  const tz = PLATTER_CENTER.z + r * (cosA * PIVOT_DIR.z - sinA * PIVOT_DIR.x);
  return { x: tx, z: tz, yaw: yawForTarget(tx, tz), radius: r };
}

const arm = {
  phase: 'rest', // rest | toGroove | lower | tracking | liftOff | toRest | settle
  onRecord: false,
  yaw: ARM_REST_YAW,
  lift: 0,
  timer: 0,
  duration: 1,
  fromYaw: ARM_REST_YAW,
  toYaw: ARM_REST_YAW,
  fromLift: 0,
};

function armGoToGroove() {
  const target = grooveTarget(getProgressSafe());
  const targetYaw = nearestYaw(target.yaw, arm.yaw);
  arm.fromYaw = arm.yaw;
  arm.toYaw = targetYaw;
  arm.fromLift = arm.lift;
  arm.timer = 0;
  arm.duration = clamp(Math.abs(targetYaw - arm.yaw) / 1.85, 0.58, 1.18);
  arm.phase = 'toGroove';
  arm.onRecord = false;
}

function armReturnToRest() {
  if (arm.phase === 'rest') return;
  arm.fromYaw = arm.yaw;
  arm.fromLift = arm.lift;
  arm.timer = 0;
  arm.duration = 0.38;
  arm.phase = 'liftOff';
  arm.onRecord = false;
}

function updateArm(dt) {
  arm.timer += dt;
  const t = clamp(arm.timer / arm.duration, 0, 1);
  switch (arm.phase) {
    case 'toGroove': {
      const liftT = clamp(arm.timer / 0.26, 0, 1);
      arm.lift = lerp(arm.fromLift, 1, smooth(liftT));
      arm.yaw = lerp(arm.fromYaw, arm.toYaw, easeInOut(t));
      if (t >= 1) {
        arm.phase = 'lower';
        arm.timer = 0;
        arm.duration = 0.72;
        arm.fromLift = 1;
        arm.fromYaw = arm.yaw;
      }
      break;
    }
    case 'lower': {
      const target = grooveTarget(getProgressSafe());
      arm.toYaw = nearestYaw(target.yaw, arm.yaw);
      arm.yaw = damp(arm.yaw, arm.toYaw, 7, dt);
      arm.lift = lerp(1, 0, easeInOut(t));
      if (t >= 1) {
        arm.phase = 'tracking';
        arm.onRecord = true;
        arm.lift = 0;
      }
      break;
    }
    case 'tracking': {
      const target = grooveTarget(getProgressSafe());
      arm.toYaw = nearestYaw(target.yaw, arm.yaw);
      arm.yaw = damp(arm.yaw, arm.toYaw, 5.5, dt);
      arm.lift = damp(arm.lift, 0, 8, dt);
      break;
    }
    case 'liftOff': {
      arm.lift = lerp(arm.fromLift, 1, easeInOut(t));
      if (t >= 1) {
        arm.phase = 'toRest';
        arm.timer = 0;
        arm.fromYaw = arm.yaw;
        arm.toYaw = nearestYaw(ARM_REST_YAW, arm.yaw);
        arm.fromLift = 1;
        arm.duration = clamp(Math.abs(arm.toYaw - arm.fromYaw) / 1.8, 0.58, 1.02);
      }
      break;
    }
    case 'toRest': {
      arm.yaw = lerp(arm.fromYaw, arm.toYaw, easeInOut(t));
      arm.lift = 1;
      if (t >= 1) {
        arm.phase = 'settle';
        arm.timer = 0;
        arm.duration = 0.3;
        arm.fromLift = 1;
        arm.fromYaw = arm.toYaw;
      }
      break;
    }
    case 'settle': {
      arm.yaw = arm.toYaw;
      arm.lift = lerp(arm.fromLift, 0, easeInOut(t));
      if (t >= 1) {
        arm.phase = 'rest';
        arm.lift = 0;
      }
      break;
    }
    default: {
      arm.yaw = ARM_REST_YAW;
      arm.lift = 0;
      arm.onRecord = false;
    }
  }
  armYaw.rotation.y = arm.yaw;
  armPitch.rotation.z = lerp(ARM_PITCH_DOWN, ARM_PITCH_UP, arm.lift);
  if (cueLever) cueLever.rotation.z = lerp(-0.18, 0.16, arm.lift);
}

/* ==========================================================================
   音频引擎接入
   ========================================================================== */
const BUILTIN_META = [
  { title: '雨夜咖啡', en: 'Rainy Café', subtitle: 'Rainy Café · AURELIA LIVE ENSEMBLE', bpm: 74, duration: (64 * 60) / 74 },
  { title: '黄昏唱片行', en: 'Golden Hour', subtitle: 'Golden Hour · AURELIA LIVE ENSEMBLE', bpm: 82, duration: (64 * 60) / 82 },
];

class NullAudioEngine {
  constructor({ onEnded } = {}) {
    this.onEnded = onEnded || (() => {});
    this.pos = 0; this.playing = false; this.rate = 1; this.vol = 0.72; this.noiseOn = true; this.noiseVol = 0.38;
    this.kind = 'procedural'; this.idx = 0; this.filename = ''; this.dur = BUILTIN_META[0].duration;
    this.lastTick = 0; this.endedFired = false;
  }
  async ensure() { return true; }
  _advance() {
    const now = performance.now();
    if (this.playing) {
      this.pos += ((now - this.lastTick) / 1000) * this.rate;
      if (this.pos >= this.dur) { this.pos = this.dur; this.playing = false; if (!this.endedFired) { this.endedFired = true; this.onEnded(); } }
    }
    this.lastTick = now;
  }
  async play() { if (this.pos >= this.dur - 0.03) { this.pos = 0; this.endedFired = false; } this.playing = true; this.lastTick = performance.now(); }
  pause() { this._advance(); this.playing = false; }
  async selectTrack(i) { this.pause(); this.kind = 'procedural'; this.idx = clamp(i, 0, 1); this.dur = BUILTIN_META[this.idx].duration; this.pos = 0; this.endedFired = false; }
  async loadLocalFile(file) { this.pause(); this.kind = 'local'; this.filename = file.name; this.dur = 36; this.pos = 0; this.endedFired = false; return { name: file.name, duration: this.dur }; }
  setRate(r) { this._advance(); this.rate = r; }
  setVolume(v) { this.vol = v; }
  setNoiseEnabled(b) { this.noiseOn = !!b; }
  setNoiseVolume(v) { this.noiseVol = v; }
  getPosition() { this._advance(); return this.pos; }
  getDuration() { return this.dur; }
  getProgress() { return this.dur ? clamp(this.getPosition() / this.dur, 0, 1) : 0; }
  getSourceInfo() { return { kind: this.kind, trackIndex: this.idx, title: this.kind === 'local' ? this.filename : BUILTIN_META[this.idx].title, subtitle: '', filename: this.filename, duration: this.dur }; }
  async seekFraction(f) { const was = this.playing; this._advance(); this.playing = false; this.pos = clamp(f, 0, 1) * this.dur; this.endedFired = false; if (was) { this.playing = true; this.lastTick = performance.now(); } }
  getMetrics() { return { contextState: 'fallback', playing: this.playing, rms: 0, peak: 0, activeVoices: 0, noiseLevel: 0, position: this.getPosition(), duration: this.dur, progress: this.getProgress(), rate: this.rate, kind: this.kind, title: '' }; }
}

const TrackCtor = window.VinylAudioEngine;
let engine;
try {
  if (typeof TrackCtor !== 'function') throw new Error('VinylAudioEngine missing');
  engine = new TrackCtor({ onEnded: handleEngineEnded, onError: handleEngineError });
} catch (err) {
  console.warn('[AURELIA] audio engine unavailable, using silent fallback', err);
  engine = new NullAudioEngine({ onEnded: handleEngineEnded });
}
let localFile = null;
let localDuration = 0;
let localDisplayName = '';

function safeEngineCall(fn, fallback = undefined) {
  try { return typeof fn === 'function' ? fn() : fallback; } catch (err) { return fallback; }
}
function getPositionSafe() { return safeEngineCall(() => engine.getPosition(), 0) || 0; }
function getDurationSafe() { return safeEngineCall(() => engine.getDuration(), BUILTIN_META[0].duration) || BUILTIN_META[0].duration; }
function getProgressSafe() {
  const d = getDurationSafe();
  return d > 0 ? clamp(getPositionSafe() / d, 0, 1) : 0;
}
function getEngineInfo() {
  return safeEngineCall(() => engine.getSourceInfo(), null) || {};
}
function getEngineMetrics() {
  return safeEngineCall(() => engine.getMetrics(), null) || {};
}

function handleEngineEnded() {
  state.playing = false;
  state.ended = true;
  state.pausedOnce = false;
  updatePlayUI();
  updateProgressUI(true);
  armReturnToRest();
  showToast('唱片已转到最后一圈，唱臂自动归位');
}
function handleEngineError(err) {
  console.warn('[AURELIA] audio error', err);
  if (state.playing) {
    state.playing = false;
    updatePlayUI();
  }
}

/* ==========================================================================
   界面状态同步
   ========================================================================== */
let trackSwitchBusy = false;

function rpmText(rpm = state.rpm) {
  return Math.abs(rpm - RPM_45) < 0.5 ? '45' : '33⅓';
}

function updatePlayUI() {
  dom.playBtn.classList.toggle('is-playing', state.playing);
  dom.playBtn.setAttribute('aria-pressed', state.playing ? 'true' : 'false');
  dom.playBtn.setAttribute('aria-label', state.playing ? '暂停' : '播放');
  dom.playBtn.title = state.playing ? '暂停（空格）' : '播放（空格）';
  let text = '待机';
  let pillState = 'idle';
  if (state.playing) { text = '播放中'; pillState = 'playing'; }
  else if (state.pausedOnce && !state.ended) { text = '已暂停'; pillState = 'paused'; }
  dom.statusText.textContent = text;
  dom.statusPill.dataset.state = pillState;
}

function updateTrackUI() {
  const duration = getDurationSafe();
  const kindIsLocal = state.sourceKind === 'local' && state.localLoaded;
  dom.trackBtn0.classList.toggle('is-active', !kindIsLocal && state.trackIndex === 0);
  dom.trackBtn1.classList.toggle('is-active', !kindIsLocal && state.trackIndex === 1);
  dom.localTrackBtn.classList.toggle('is-active', kindIsLocal);
  for (const btn of [dom.trackBtn0, dom.trackBtn1, dom.localTrackBtn]) {
    btn.setAttribute('aria-pressed', btn.classList.contains('is-active') ? 'true' : 'false');
  }
  if (kindIsLocal) {
    dom.trackTitle.textContent = localDisplayName || '本地唱片';
    dom.trackSubtitle.textContent = `本地唱片 · ${localDisplayName ? '实时驱动唱盘与唱臂' : 'MP3 / WAV'}`;
    dom.sourceBadge.textContent = '本地唱片';
    dom.sourceBadge.classList.add('is-local');
    dom.localTrackBtn.hidden = false;
    dom.localTrackTitle.textContent = localDisplayName || '本地唱片';
    dom.localTrackMeta.textContent = '本地唱片 · 实时联动';
    dom.trackDur2.textContent = fmtTime(duration);
  } else {
    const idx = state.trackIndex === 1 ? 1 : 0;
    const meta = BUILTIN_META[idx];
    dom.trackTitle.textContent = meta.title;
    dom.trackSubtitle.textContent = meta.subtitle;
    dom.sourceBadge.textContent = '实时合成';
    dom.sourceBadge.classList.remove('is-local');
  }
  dom.timeTotal.textContent = fmtTime(duration);
  dom.recordSpec.textContent = `SIDE A · ${rpmText()} RPM`;
}

function updateRpmUI() {
  const is45 = Math.abs(state.rpm - RPM_45) < 0.5;
  dom.rpmNote.textContent = is45 ? '45 RPM' : '33⅓ RPM';
  dom.rpmSwitch.querySelectorAll('button').forEach((btn) => {
    const active = Math.abs(parseFloat(btn.dataset.rpm) - state.rpm) < 0.5;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  dom.recordSpec.textContent = `SIDE A · ${rpmText()} RPM`;
  rpmLed33Mat.emissiveIntensity = is45 ? 0.08 : 1.8;
  rpmLed45Mat.emissiveIntensity = is45 ? 1.8 : 0.08;
}

function updateVolumeUI() {
  const pct = Math.round(state.volume * 100);
  dom.volumeControl.value = String(pct);
  dom.volumeValue.textContent = String(pct);
  dom.volumeControl.setAttribute('aria-valuetext', `${pct}%`);
}

function updateNoiseUI() {
  const pct = Math.round(state.noiseVolume * 100);
  dom.noiseControl.value = String(pct);
  dom.noiseValue.textContent = String(pct);
  dom.noiseToggle.setAttribute('aria-checked', state.noiseEnabled ? 'true' : 'false');
  dom.noiseGroup.classList.toggle('is-off', !state.noiseEnabled);
  dom.noiseControl.setAttribute('aria-valuetext', `${pct}%${state.noiseEnabled ? '' : '（底噪已关闭）'}`);
}

function updateAlbumUI(silent = true) {
  const cfg = ALBUMS[state.album] || ALBUMS.classic;
  dom.albumSwatches.querySelectorAll('.swatch').forEach((btn) => {
    const active = btn.dataset.album === state.album;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  dom.albumName.textContent = cfg.name;
}

let lastProgressUi = -1;
let lastSecondsUi = -1;
let lastTotalSecondsUi = -1;
function updateProgressUI(force = false) {
  const pos = getPositionSafe();
  const dur = getDurationSafe();
  const progress = dur > 0 ? clamp(pos / dur, 0, 1) : 0;
  if (force || Math.abs(progress - lastProgressUi) > 0.00025) {
    lastProgressUi = progress;
    const pct = (progress * 100).toFixed(2);
    dom.progressFill.style.width = `${pct}%`;
    dom.progressKnob.style.left = `${pct}%`;
    dom.progressTrack.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
  }
  const sec = Math.floor(pos);
  if (force || sec !== lastSecondsUi) {
    lastSecondsUi = sec;
    dom.timeCurrent.textContent = fmtTime(pos);
  }
  const totalSec = Math.floor(dur);
  if (force || totalSec !== lastTotalSecondsUi) {
    lastTotalSecondsUi = totalSec;
    dom.timeTotal.textContent = fmtTime(dur);
  }
}

function previewProgressUI(fraction) {
  const f = clamp(fraction, 0, 1);
  const pct = (f * 100).toFixed(2);
  dom.progressFill.style.width = `${pct}%`;
  dom.progressKnob.style.left = `${pct}%`;
  dom.progressTrack.setAttribute('aria-valuenow', String(Math.round(f * 100)));
  dom.timeCurrent.textContent = fmtTime(f * getDurationSafe());
}

/* ==========================================================================
   动作函数
   ========================================================================== */
let playToken = 0;

async function setPlaying(shouldPlay) {
  const token = ++playToken;
  if (shouldPlay) {
    try {
      if (typeof engine.ensure === 'function') await engine.ensure();
      if (token !== playToken) { try { engine.pause(); } catch (_) {} return; }
      await engine.play();
      if (token !== playToken) { try { engine.pause(); } catch (_) {} return; }
      state.playing = true;
      state.pausedOnce = false;
      state.ended = false;
      hideGestureHint();
      updatePlayUI();
      armGoToGroove();
      updateProgressUI(true);
    } catch (err) {
      console.warn('[AURELIA] play failed', err);
      state.playing = false;
      updatePlayUI();
      showToast(`无法启动音频：${err && err.message ? err.message : '请检查浏览器音频权限'}`, 'error');
    }
  } else {
    try { engine.pause(); } catch (err) { console.warn(err); }
    state.playing = false;
    state.pausedOnce = true;
    updatePlayUI();
    armReturnToRest();
  }
}

function togglePlay() {
  return setPlaying(!state.playing);
}

function setRpm(rpm, opts = {}) {
  const next = Math.abs(rpm - RPM_45) < 0.5 ? RPM_45 : RPM_33;
  const changed = Math.abs(next - state.rpm) > 0.1;
  state.rpm = next;
  const rate = next === RPM_45 ? RATE_45 : 1;
  try { engine.setRate(rate); } catch (err) { console.warn(err); }
  updateRpmUI();
  if (changed && !opts.silent) {
    showToast(next === RPM_45 ? '已切换至 45 RPM · 转速与音调同步提升 35%' : '已切换至 33⅓ RPM · 回到温暖慢转');
  }
}

function setVolume(value, opts = {}) {
  const v = clamp(Number(value), 0, 1);
  state.volume = v;
  try { engine.setVolume(v); } catch (err) { console.warn(err); }
  updateVolumeUI();
}

function setNoiseEnabled(enabled, opts = {}) {
  const next = !!enabled;
  const changed = next !== state.noiseEnabled;
  state.noiseEnabled = next;
  try { engine.setNoiseEnabled(next); } catch (err) { console.warn(err); }
  updateNoiseUI();
  if (changed && !opts.silent) showToast(next ? '唱针底噪：已开启' : '唱针底噪：已关闭');
}

function setNoiseVolume(value, opts = {}) {
  const v = clamp(Number(value), 0, 1);
  state.noiseVolume = v;
  try { engine.setNoiseVolume(v); } catch (err) { console.warn(err); }
  updateNoiseUI();
}

function setAlbum(variant, opts = {}) {
  if (!ALBUMS[variant] || state.album === variant) return;
  state.album = variant;
  const cfg = ALBUMS[variant];

  recordTopMat.color.setHex(cfg.base);
  recordTopMat.roughness = cfg.roughness;
  recordTopMat.metalness = cfg.metalness;
  recordTopMat.clearcoat = cfg.clearcoat;
  recordTopMat.clearcoatRoughness = cfg.clearcoatRoughness;
  recordTopMat.opacity = cfg.opacity;
  if (recordTopMat.transparent !== cfg.transparent) {
    recordTopMat.transparent = cfg.transparent;
    recordTopMat.needsUpdate = true;
  }
  recordTopMat.normalScale.set(cfg.normalScale, cfg.normalScale);

  recordEdgeMat.color.setHex(cfg.edge);
  recordEdgeMat.opacity = cfg.opacity;
  if (recordEdgeMat.transparent !== cfg.transparent) {
    recordEdgeMat.transparent = cfg.transparent;
    recordEdgeMat.needsUpdate = true;
  }

  glowUniforms.uHighlight.value.copy(srgbVec(cfg.overlay));
  glowUniforms.uSecondary.value.copy(srgbVec(cfg.secondary));
  glowUniforms.uIntensity.value = cfg.overlayIntensity;
  labelMat.map = labelTextures[cfg.labelVariant];
  labelMat.needsUpdate = true;
  labelRingMat.color.setHex(cfg.ring);
  recordSheenMat.opacity = variant === 'classic' ? 0.04 : variant === 'amber' ? 0.055 : 0.025;

  updateAlbumUI();
  if (!opts.silent) showToast(`已换入唱片：${cfg.name}`);
}

function cleanName(name) {
  return String(name || '本地唱片').replace(/\.[^.]+$/, '');
}

async function switchToTrack(index, opts = {}) {
  if (trackSwitchBusy) return;
  if (index === 2 && !state.localLoaded) return;
  const wasPlaying = state.playing;
  trackSwitchBusy = true;
  try {
    if (wasPlaying) { try { await engine.pause(); } catch (_) {} state.playing = false; }
    if (index === 0 || index === 1) {
      if (typeof engine.selectTrack === 'function') await engine.selectTrack(index);
      state.trackIndex = index;
      state.sourceKind = 'procedural';
    } else {
      if (!localFile) throw new Error('本地唱片尚未载入');
      await engine.loadLocalFile(localFile);
      state.trackIndex = 2;
      state.sourceKind = 'local';
    }
    state.ended = false;
    state.pausedOnce = false;
    updateTrackUI();
    lastProgressUi = -1;
    updateProgressUI(true);
    if (wasPlaying || opts.autoPlay) {
      await setPlaying(true);
    } else {
      updatePlayUI();
      armReturnToRest();
    }
    if (!opts.silent) {
      const name = index === 2 ? (localDisplayName || '本地唱片') : BUILTIN_META[index].title;
      showToast(`已换唱片：${name}`);
    }
  } catch (err) {
    console.warn('[AURELIA] switch track failed', err);
    showToast(err && err.message ? err.message : '切换唱片失败', 'error');
    updateTrackUI();
    updatePlayUI();
  } finally {
    trackSwitchBusy = false;
  }
}

function nextTrack() {
  let next;
  if (state.trackIndex === 0) next = 1;
  else if (state.trackIndex === 1) next = state.localLoaded ? 2 : 0;
  else next = 0;
  return switchToTrack(next);
}
function prevTrack() {
  let prev;
  if (state.trackIndex === 0) prev = state.localLoaded ? 2 : 1;
  else if (state.trackIndex === 1) prev = 0;
  else prev = 1;
  return switchToTrack(prev);
}

async function importLocalFile(file) {
  if (!file) return;
  const validExt = /\.(mp3|wav)$/i.test(file.name || '');
  const validMime = /^audio\/(mpeg|mp3|wav|x-wav|wave)$/i.test(file.type || '');
  if (!validExt && !validMime) {
    showToast('请选择 .mp3 或 .wav 格式的本地唱片', 'error');
    return;
  }
  const prevIndex = state.trackIndex;
  const prevKind = state.sourceKind;
  const wasPlaying = state.playing;
  const originalLabel = dom.importBtn.querySelector('span').textContent;
  dom.importBtn.disabled = true;
  dom.importBtn.querySelector('span').textContent = '正在读取唱片…';
  try {
    if (wasPlaying) { try { await engine.pause(); } catch (_) {} state.playing = false; }
    if (typeof engine.ensure === 'function') await engine.ensure();
    const info = await engine.loadLocalFile(file);
    localFile = file;
    localDisplayName = cleanName(file.name);
    localDuration = (info && Number.isFinite(info.duration) && info.duration > 0) ? info.duration : getDurationSafe();
    state.localLoaded = true;
    state.localFileName = file.name;
    state.trackIndex = 2;
    state.sourceKind = 'local';
    state.ended = false;
    state.pausedOnce = false;
    dom.localTrackBtn.hidden = false;
    dom.localTrackTitle.textContent = localDisplayName;
    dom.localTrackMeta.textContent = `本地唱片 · ${(file.name.split('.').pop() || 'AUDIO').toUpperCase()}`;
    dom.trackDur2.textContent = fmtTime(localDuration);
    updateTrackUI();
    lastProgressUi = -1;
    updateProgressUI(true);
    await setPlaying(true);
    showToast(`已放入本地唱片：${localDisplayName} · 转速与唱臂实时联动`);
  } catch (err) {
    console.warn('[AURELIA] import local file failed', err);
    showToast(err && err.message ? err.message : '无法读取这张本地唱片，请换一个 MP3 / WAV 文件', 'error');
    state.trackIndex = prevIndex;
    state.sourceKind = prevKind;
    try {
      if (prevKind === 'local' && localFile) await engine.loadLocalFile(localFile);
      else if (typeof engine.selectTrack === 'function') await engine.selectTrack(prevIndex === 1 ? 1 : 0);
    } catch (_) {}
    updateTrackUI();
    if (wasPlaying) { await setPlaying(true); } else updatePlayUI();
  } finally {
    dom.importBtn.disabled = false;
    dom.importBtn.querySelector('span').textContent = originalLabel;
  }
}

async function seekFraction(fraction) {
  const f = clamp(Number(fraction), 0, 1);
  try {
    if (typeof engine.ensure === 'function') await engine.ensure();
    if (typeof engine.seekFraction === 'function') await engine.seekFraction(f);
    state.ended = false;
    previewProgressUI(f);
    lastProgressUi = f;
    if (arm.phase === 'tracking' || arm.phase === 'lower') {
      arm.toYaw = nearestYaw(grooveTarget(f).yaw, arm.yaw);
    }
    updateProgressUI(true);
  } catch (err) {
    console.warn('[AURELIA] seek failed', err);
  }
}

/* ==========================================================================
   DOM 事件
   ========================================================================== */
dom.playBtn.addEventListener('click', () => togglePlay());
dom.prevBtn.addEventListener('click', () => prevTrack());
dom.nextBtn.addEventListener('click', () => nextTrack());
dom.trackList.addEventListener('click', (e) => {
  const btn = e.target.closest('.track-btn');
  if (!btn) return;
  const idx = Number(btn.dataset.track);
  if (Number.isFinite(idx) && idx !== state.trackIndex) switchToTrack(idx);
});
dom.rpmSwitch.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  setRpm(parseFloat(btn.dataset.rpm));
});
dom.albumSwatches.addEventListener('click', (e) => {
  const btn = e.target.closest('.swatch');
  if (btn) setAlbum(btn.dataset.album);
});
dom.volumeControl.addEventListener('input', () => setVolume(Number(dom.volumeControl.value) / 100));
dom.noiseControl.addEventListener('input', () => setNoiseVolume(Number(dom.noiseControl.value) / 100));
dom.noiseToggle.addEventListener('click', () => setNoiseEnabled(!state.noiseEnabled));
dom.importBtn.addEventListener('click', () => dom.fileInput.click());
dom.fileInput.addEventListener('change', async () => {
  const f = dom.fileInput.files && dom.fileInput.files[0];
  dom.fileInput.value = '';
  if (f) await importLocalFile(f);
});
dom.resetViewBtn.addEventListener('click', () => {
  resetView(false);
  hideGestureHint();
  showToast('观赏视角已复位');
});

// 进度条拖拽跳转
let progressDragging = false;
let progressPreview = 0;
function fractionFromPointer(e) {
  const rect = dom.progressTrack.getBoundingClientRect();
  return clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
}
dom.progressTrack.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  progressDragging = true;
  progressPreview = fractionFromPointer(e);
  previewProgressUI(progressPreview);
  try { dom.progressTrack.setPointerCapture(e.pointerId); } catch (_) {}
});
dom.progressTrack.addEventListener('pointermove', (e) => {
  if (!progressDragging) return;
  progressPreview = fractionFromPointer(e);
  previewProgressUI(progressPreview);
});
function finishProgressDrag(e) {
  if (!progressDragging) return;
  progressDragging = false;
  progressPreview = fractionFromPointer(e);
  seekFraction(progressPreview);
}
dom.progressTrack.addEventListener('pointerup', finishProgressDrag);
dom.progressTrack.addEventListener('pointercancel', () => { progressDragging = false; updateProgressUI(true); });

window.addEventListener('keydown', (e) => {
  const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
  if (e.code === 'Space') {
    if (tag === 'button') return;
    e.preventDefault();
    togglePlay();
  } else if (e.code === 'KeyN' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    setNoiseEnabled(!state.noiseEnabled);
  } else if (e.code === 'ArrowUp' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    setVolume(state.volume + 0.05);
  } else if (e.code === 'ArrowDown' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    setVolume(state.volume - 0.05);
  }
});

/* ==========================================================================
   3D 拾取：物理拨杆 / 转速开关 / 音量旋钮拖拽
   ========================================================================== */
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
let pointerDownInfo = null;
let volumeDrag = null;
let hoverControl = null;

function setPointerNdc(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}
function pickControlAt(e) {
  setPointerNdc(e);
  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObjects(interactiveMeshes, false);
  for (const hit of hits) {
    const c = hit.object.userData.control;
    if (c) return { control: c, tooltip: hit.object.userData.tooltip || '' };
  }
  return null;
}
function showSceneTooltip(clientX, clientY, text) {
  dom.sceneTooltip.textContent = text;
  dom.sceneTooltip.style.transform = `translate3d(${clientX + 16}px, ${clientY + 16}px, 0)`;
  dom.sceneTooltip.classList.add('is-visible');
}
function hideSceneTooltip() {
  dom.sceneTooltip.classList.remove('is-visible');
}
function clearHover() {
  hoverControl = null;
  dom.stage.classList.remove('is-hovering');
  hideSceneTooltip();
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const hit = pickControlAt(e);
  pointerDownInfo = {
    pointerId: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    control: hit ? hit.control : null,
    moved: false,
  };
  viewTween = null;
  if (hit) {
    e.stopPropagation();
    e.preventDefault();
    hideSceneTooltip();
    if (hit.control === 'volume') {
      volumeDrag = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startVol: state.volume,
      };
      dom.stage.style.cursor = 'ns-resize';
    }
  } else {
    dom.stage.classList.add('is-dragging');
    hideSceneTooltip();
  }
}, { capture: true });

window.addEventListener('pointermove', (e) => {
  if (volumeDrag) {
    e.preventDefault();
    e.stopPropagation();
    const dy = volumeDrag.startY - e.clientY;
    const dx = e.clientX - volumeDrag.startX;
    const next = clamp(volumeDrag.startVol + dy * 0.0044 + dx * 0.0018, 0, 1);
    setVolume(next);
    return;
  }
  if (pointerDownInfo) {
    if (Math.hypot(e.clientX - pointerDownInfo.x, e.clientY - pointerDownInfo.y) > 6) pointerDownInfo.moved = true;
    if (pointerDownInfo.control) return;
    hideSceneTooltip();
    return;
  }
  if (e.target !== renderer.domElement) {
    if (hoverControl) clearHover();
    return;
  }
  const hit = pickControlAt(e);
  if (hit) {
    hoverControl = hit.control;
    dom.stage.classList.add('is-hovering');
    dom.stage.style.cursor = hit.control === 'volume' ? 'ns-resize' : 'pointer';
    showSceneTooltip(e.clientX, e.clientY, hit.tooltip);
  } else if (hoverControl || dom.sceneTooltip.classList.contains('is-visible')) {
    hoverControl = null;
    dom.stage.classList.remove('is-hovering');
    dom.stage.style.cursor = '';
    hideSceneTooltip();
  }
}, { capture: true });

window.addEventListener('pointerup', (e) => {
  if (volumeDrag) {
    e.stopPropagation();
    volumeDrag = null;
    pointerDownInfo = null;
    dom.stage.style.cursor = '';
    dom.stage.classList.remove('is-dragging');
    return;
  }
  if (!pointerDownInfo) return;
  const info = pointerDownInfo;
  pointerDownInfo = null;
  dom.stage.classList.remove('is-dragging');
  if (!info.control) return;
  e.stopPropagation();
  const dist = Math.hypot(e.clientX - info.x, e.clientY - info.y);
  if (!info.moved && dist < 8) {
    if (info.control === 'play') togglePlay();
    else if (info.control === 'rpm') setRpm(Math.abs(state.rpm - RPM_45) < 0.5 ? RPM_33 : RPM_45);
  }
}, { capture: true });

window.addEventListener('pointercancel', () => {
  volumeDrag = null;
  pointerDownInfo = null;
  dom.stage.style.cursor = '';
  dom.stage.classList.remove('is-dragging');
});
window.addEventListener('blur', () => {
  volumeDrag = null;
  pointerDownInfo = null;
  dom.stage.style.cursor = '';
  dom.stage.classList.remove('is-dragging');
});
renderer.domElement.addEventListener('pointerleave', () => {
  if (!pointerDownInfo && !volumeDrag) clearHover();
});

function getControlScreenPos(control) {
  const anchor = controlAnchors[control];
  if (!anchor) return null;
  const v = new THREE.Vector3();
  anchor.getWorldPosition(v);
  v.project(camera);
  const rect = renderer.domElement.getBoundingClientRect();
  return {
    x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
    y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
  };
}

/* ==========================================================================
   初始化 UI 与引擎参数
   ========================================================================== */
try {
  if (typeof engine.setVolume === 'function') engine.setVolume(state.volume);
  if (typeof engine.setNoiseEnabled === 'function') engine.setNoiseEnabled(state.noiseEnabled);
  if (typeof engine.setNoiseVolume === 'function') engine.setNoiseVolume(state.noiseVolume);
  if (typeof engine.setRate === 'function') engine.setRate(1);
} catch (err) { console.warn('[AURELIA] engine init params', err); }
dom.trackDur0.textContent = fmtTime(BUILTIN_META[0].duration);
dom.trackDur1.textContent = fmtTime(BUILTIN_META[1].duration);
updateTrackUI();
updateRpmUI();
updateVolumeUI();
updateNoiseUI();
updateAlbumUI();
updatePlayUI();
updateProgressUI(true);

/* ==========================================================================
   渲染循环
   ========================================================================== */
const clock = new THREE.Clock();
let elapsed = 0;
let spinAngle = 0;
let spinSpeed = 0;
let frameCount = 0;
let dustAttr = null;

function updateVisualMechanics(dt) {
  // 转盘惯性
  const targetSpeed = state.playing ? (state.rpm * Math.PI * 2) / 60 : 0;
  spinSpeed = damp(spinSpeed, targetSpeed, state.playing ? 1.9 : 1.05, dt);
  if (!state.playing && Math.abs(spinSpeed) < 0.002) spinSpeed = 0;
  spinAngle += spinSpeed * dt;
  platterSpinner.rotation.y = spinAngle;
  if (spinAngle > Math.PI * 2000) {
    const wrap = Math.PI * 2;
    spinAngle %= wrap;
    platterSpinner.rotation.y = spinAngle;
  }

  // 物理拨杆
  const powerTarget = state.playing ? -0.46 : 0.46;
  powerHandle.rotation.x = damp(powerHandle.rotation.x, powerTarget, 8.5, dt);
  ledMat.emissiveIntensity = damp(ledMat.emissiveIntensity, state.playing ? 2.8 : 0.12, 7, dt);
  const glowTarget = state.playing ? 0.84 : 0.0;
  powerLedGlow.material.opacity = damp(powerLedGlow.material.opacity, glowTarget, 7, dt);

  // 转速拨片
  const is45 = Math.abs(state.rpm - RPM_45) < 0.5;
  speedHandle.position.x = damp(speedHandle.position.x, is45 ? 0.18 : -0.18, 11, dt);
  speedHandle.rotation.y = damp(speedHandle.rotation.y, is45 ? 0.14 : -0.14, 11, dt);

  // 音量电位器
  const volAngle = lerp(-2.356, 2.356, state.volume);
  volumeKnob.rotation.y = damp(volumeKnob.rotation.y, volAngle, 14, dt);

  // 唱臂
  updateArm(dt);

  // 碟面流光
  glowUniforms.uCamPos.value.copy(camera.position);
  glowUniforms.uTime.value = elapsed;

  // 灯光呼吸与微尘
  const flicker = 1 + Math.sin(elapsed * 2.7) * 0.012 + Math.sin(elapsed * 7.9) * 0.006;
  keyLight.intensity = 210 * flicker;
  bulbGlow.material.opacity = 0.68 + Math.sin(elapsed * 3.3) * 0.035 + Math.sin(elapsed * 8.1) * 0.018;
  if (!dustAttr) dustAttr = dustGeo.getAttribute('position');
  for (let i = 0; i < dustCount; i++) {
    const s = dustSeed[i];
    const ph = elapsed * s.speed + s.phase;
    dustAttr.array[i * 3] = s.x + Math.cos(ph * 0.8) * s.amp;
    dustAttr.array[i * 3 + 1] = s.y + Math.sin(ph) * s.amp * 0.72 + ((elapsed * 0.025 + s.phase) % 1) * 0.15;
    dustAttr.array[i * 3 + 2] = s.z + Math.sin(ph * 0.65 + 1.1) * s.amp * 0.8;
  }
  dustAttr.needsUpdate = true;
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.22);
  elapsed += dt;
  frameCount++;

  if (viewTween) {
    viewTween.t += dt / viewTween.duration;
    const k = easeInOut(clamp(viewTween.t, 0, 1));
    camera.position.lerpVectors(viewTween.fromPos, viewTween.toPos, k);
    controls.target.lerpVectors(viewTween.fromTarget, viewTween.toTarget, k);
    controls.update();
    if (viewTween.t >= 1) viewTween = null;
  } else {
    controls.update();
  }

  updateVisualMechanics(dt);
  if (!progressDragging) updateProgressUI();
  renderer.render(scene, camera);
}

/* ==========================================================================
   窗口尺寸
   ========================================================================== */
function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
  applyCameraLens();
  if (!userOrbited) resetView(true);
}
window.addEventListener('resize', onResize);

/* ==========================================================================
   调试与测试接口
   ========================================================================== */
const sceneParts = {
  turntableModel: model,
  plinth, body, platterSpinner, platterTop, platterSide, recordGroup, recordTop, recordEdge,
  recordLabel, butterflyOverlay, labelRing, spindle,
  tonearmStatic, armYaw, armPitch, armTube, headshell, cartridge, counterweight: cwWeight, armRest: restGroup,
  powerControl, powerHandle, powerLed, speedControl, speedHandle, volumeControl, volumeKnob,
  lampGroup, keyLight, sleeveGroup, dustMotes, table, matSlab,
};

window.__vinyl = {
  ready: false,
  THREE, scene, camera, renderer, controls, model, sceneParts, arm, state, ALBUMS,
  get engine() { return engine; },
  getControlScreenPos,
  togglePlay, setPlaying, setRpm, setVolume, setNoiseEnabled, setNoiseVolume, setAlbum,
  switchToTrack, nextTrack, prevTrack, importLocalFile, seekFraction,
  resetView: () => resetView(false),
  getState() {
    const metrics = getEngineMetrics();
    const info = getEngineInfo();
    return {
      ready: window.__vinyl.ready,
      playing: state.playing,
      statusText: dom.statusText.textContent,
      rpm: state.rpm,
      rpmText: rpmText(),
      volume: state.volume,
      noiseEnabled: state.noiseEnabled,
      noiseVolume: state.noiseVolume,
      album: state.album,
      trackIndex: state.trackIndex,
      sourceKind: state.sourceKind,
      localLoaded: state.localLoaded,
      title: dom.trackTitle.textContent,
      subtitle: dom.trackSubtitle.textContent,
      position: getPositionSafe(),
      duration: getDurationSafe(),
      progress: getProgressSafe(),
      armPhase: arm.phase,
      armOnRecord: arm.onRecord,
      armYaw: arm.yaw,
      armLift: arm.lift,
      armTargetGuess: (() => { const g = grooveTarget(getProgressSafe()); return { ...g, unwrappedYaw: nearestYaw(g.yaw, arm.yaw) }; })(),
      spinSpeed,
      spinAngle,
      frameCount,
      renderCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      audio: metrics,
      engineInfo: info,
    };
  },
};

/* ==========================================================================
   启动
   ========================================================================== */
animate();
requestAnimationFrame(() => requestAnimationFrame(() => {
  dom.loading.classList.add('is-done');
  window.__vinyl.ready = true;
  document.dispatchEvent(new CustomEvent('vinyl-ready'));
}));
// 兜底：极端情况下首帧极慢，也不让加载层永久遮挡
setTimeout(() => dom.loading.classList.add('is-done'), 6000);