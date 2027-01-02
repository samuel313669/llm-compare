import * as THREE from 'three';

export const CAMERA_MODES = {
  FIRST_PERSON: 'first-person',
  CHASE: 'chase',
  ORBIT: 'orbit',
};

const CAM_VALID_MODES = new Set([
  CAMERA_MODES.FIRST_PERSON,
  CAMERA_MODES.CHASE,
  CAMERA_MODES.ORBIT,
]);

const CAM_FP_DEFAULT_FOV = 72.0;
const CAM_CHASE_FOV = 64.0;
const CAM_ORBIT_FOV = 56.0;

const CAM_ORBIT_DEFAULT_POS = new THREE.Vector3(165, 108, 225);
const CAM_ORBIT_DEFAULT_TARGET = new THREE.Vector3(-10, 24, 15);

const HUD_SPARKLINE_CAPACITY = 140;
const HUD_SPARKLINE_WIDTH = 240;
const HUD_SPARKLINE_HEIGHT = 46;
const HUD_SPARKLINE_INTERVAL = 1 / 30;
const HUD_G_MIN = -0.5;
const HUD_G_MAX = 4.6;
const HUD_G_CLASSES = ['g-normal', 'g-high', 'g-airtime', 'g-inverted'];

function camClamp(val, minVal, maxVal) {
  return Math.max(minVal, Math.min(maxVal, val));
}

function hudFormatG(val) {
  const safe = Number.isFinite(val) ? val : 1.0;
  if (Math.abs(safe) < 0.05) return '+0.0G';
  return `${safe >= 0 ? '+' : ''}${safe.toFixed(1)}G`;
}

function hudGToY(gVal, height) {
  const padTop = 5;
  const padBottom = 5;
  const usable = height - padTop - padBottom;
  const norm = camClamp((gVal - HUD_G_MIN) / (HUD_G_MAX - HUD_G_MIN), 0, 1);
  return height - padBottom - norm * usable;
}

function hudDotColorForG(gVal, isInverted) {
  if (isInverted) return '#dc9dff';
  if (gVal >= 2.5) return '#ff5b6e';
  if (gVal <= 0.35) return '#4bf3ff';
  return '#ffe099';
}

function hudClassifyGState(gVal, tel, isInverted) {
  if (isInverted) {
    return { cls: 'g-inverted', label: '倒立 INVERTED' };
  }
  if (gVal >= 2.5) {
    return {
      cls: 'g-high',
      label: gVal >= 3.3 ? '极限过载 HIGH-G' : '高过载 PULL-G',
    };
  }
  if (gVal <= 0.35) {
    return {
      cls: 'g-airtime',
      label: gVal < 0.0 ? '强失重 EJECTOR' : '失重 AIRTIME',
    };
  }
  if (tel && tel.isHovering) {
    return { cls: 'g-normal', label: '高空悬停 HOVER' };
  }
  if (tel && tel.isOnChainLift) {
    return { cls: 'g-normal', label: '链条牵引 LIFT' };
  }
  if (tel && tel.isBraking) {
    return { cls: 'g-normal', label: '磁力制动 BRAKE' };
  }
  return { cls: 'g-normal', label: '平稳 CRUISE' };
}

function hudApplyGClass(el, activeClass) {
  if (!el) return;
  for (let i = 0; i < HUD_G_CLASSES.length; i++) {
    const cls = HUD_G_CLASSES[i];
    if (cls === activeClass) {
      el.classList.add(cls);
    } else {
      el.classList.remove(cls);
    }
  }
}

function hudIsEditableTarget(target) {
  if (!target || !target.tagName) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || !!target.isContentEditable;
}

/**
 * Multi-viewpoint camera controller (First-Person / Third-Person Chase / Free Orbit)
 * paired with a live sunset glassmorphism telemetry HUD & rolling G-force oscilloscope.
 */
export class CameraAndHudController {
  constructor({ camera, controls, train, physics, audio } = {}) {
    this.camera = camera || null;
    this.controls = controls || null;
    this.train = train || null;
    this.physics = physics || null;
    this.audio = audio || null;

    this.mode = CAMERA_MODES.FIRST_PERSON;
    this.paused = false;

    this._currentFov = camera && Number.isFinite(camera.fov) ? camera.fov : CAM_FP_DEFAULT_FOV;
    this._chaseInitialized = false;
    this._chaseLoopBlend = 0.0;
    this._orbitInitialized = false;
    this._userMovedOrbit = false;
    this._lastSectionId = null;
    this._lastLapDisplay = -1;
    this._lastAudioMuted = null;
    this._fallbackMuted = false;
    this._sectionPulseTimer = null;

    // Preallocated scratch vectors for zero-GC per-frame updates
    this._worldUp = new THREE.Vector3(0, 1, 0);
    this._fpEyeWorld = new THREE.Vector3();
    this._fpLookWorld = new THREE.Vector3();
    this._chasePos = new THREE.Vector3();
    this._chaseLook = new THREE.Vector3();
    this._chaseTargetPos = new THREE.Vector3();
    this._chaseTargetLook = new THREE.Vector3();
    this._chaseSide = new THREE.Vector3();
    this._chaseLoopPos = new THREE.Vector3();
    this._chaseLoopLook = new THREE.Vector3();
    this._savedOrbitPos = CAM_ORBIT_DEFAULT_POS.clone();
    this._savedOrbitTarget = CAM_ORBIT_DEFAULT_TARGET.clone();

    // Rolling G-force ring buffer for the live sparkline canvas
    this._gHistory = new Float32Array(HUD_SPARKLINE_CAPACITY);
    this._gHistory.fill(1.0);
    this._gHistoryHead = 0;
    this._gSampleAccum = HUD_SPARKLINE_INTERVAL;

    // Cache DOM elements safely
    this._el = {
      lap: document.getElementById('hud-lap'),
      sectionPill: document.getElementById('hud-section-pill'),
      sectionDot: document.getElementById('hud-section-dot'),
      sectionName: document.getElementById('hud-section-name'),
      sectionEn: document.getElementById('hud-section-en'),
      speed: document.getElementById('hud-speed'),
      speedBar: document.getElementById('hud-speed-bar'),
      altitude: document.getElementById('hud-altitude'),
      gforce: document.getElementById('hud-gforce'),
      gforceBadge: document.getElementById('hud-gforce-badge'),
      gforcePeak: document.getElementById('hud-gforce-peak'),
      gforceCanvas: document.getElementById('hud-gforce-canvas'),
      btnCamFp: document.getElementById('btn-cam-fp'),
      btnCamChase: document.getElementById('btn-cam-chase'),
      btnCamOrbit: document.getElementById('btn-cam-orbit'),
      btnAudio: document.getElementById('btn-audio-toggle'),
      btnPause: document.getElementById('btn-pause-toggle'),
    };

    this._sparkCtx = null;
    this._sparkGradient = null;
    this._sparkFillGradient = null;
    this._initSparklineCanvas();

    // Configure OrbitControls cleanly with panoramic overlook defaults
    if (this.controls) {
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.06;
      this.controls.maxPolarAngle = Math.PI * 0.485;
      this.controls.minDistance = 18;
      this.controls.maxDistance = 520;
      this.controls.target.copy(CAM_ORBIT_DEFAULT_TARGET);
      this.controls.enabled = false;

      this._onControlsStart = () => {
        if (this.mode === CAMERA_MODES.ORBIT) {
          this._userMovedOrbit = true;
        }
      };
      this.controls.addEventListener('start', this._onControlsStart);
    }

    this._bindEvents();
    this._syncModeButtons();
    this._syncAudioButton();
    this._syncPauseButton();

    // Align initial first-person pose & HUD telemetry immediately
    this.update(0, 0);
  }

  _initSparklineCanvas() {
    const canvas = this._el.gforceCanvas;
    if (!canvas || typeof canvas.getContext !== 'function') return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(HUD_SPARKLINE_WIDTH * dpr);
    canvas.height = Math.round(HUD_SPARKLINE_HEIGHT * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._sparkCtx = ctx;

    // Vertical stroke gradient mapped to G-force load levels (+4.6G top -> -0.5G bottom)
    const strokeGrad = ctx.createLinearGradient(0, 4, 0, HUD_SPARKLINE_HEIGHT - 4);
    strokeGrad.addColorStop(0.0, '#ff4d6d');
    strokeGrad.addColorStop(0.36, '#ff9a4d');
    strokeGrad.addColorStop(0.68, '#ffe08a');
    strokeGrad.addColorStop(0.84, '#4bf3ff');
    strokeGrad.addColorStop(1.0, '#c084fc');
    this._sparkGradient = strokeGrad;

    const fillGrad = ctx.createLinearGradient(0, 4, 0, HUD_SPARKLINE_HEIGHT - 4);
    fillGrad.addColorStop(0.0, 'rgba(255, 77, 109, 0.28)');
    fillGrad.addColorStop(0.55, 'rgba(255, 196, 120, 0.14)');
    fillGrad.addColorStop(1.0, 'rgba(56, 242, 255, 0.04)');
    this._sparkFillGradient = fillGrad;
  }

  _bindEvents() {
    this._onUnlockGesture = () => {
      this._unlockAudio();
    };
    window.addEventListener('pointerdown', this._onUnlockGesture, { passive: true });
    window.addEventListener('keydown', this._onUnlockGesture, { passive: true });

    const blurIfMouse = (ev) => {
      if (ev && ev.detail > 0 && ev.currentTarget && typeof ev.currentTarget.blur === 'function') {
        ev.currentTarget.blur();
      }
    };

    this._onClickFp = (ev) => {
      blurIfMouse(ev);
      this._unlockAudio();
      this.setMode(CAMERA_MODES.FIRST_PERSON);
    };
    this._onClickChase = (ev) => {
      blurIfMouse(ev);
      this._unlockAudio();
      this.setMode(CAMERA_MODES.CHASE);
    };
    this._onClickOrbit = (ev) => {
      blurIfMouse(ev);
      this._unlockAudio();
      this.setMode(CAMERA_MODES.ORBIT);
    };
    this._onClickAudio = (ev) => {
      blurIfMouse(ev);
      this._toggleAudioMute();
    };
    this._onClickPause = (ev) => {
      blurIfMouse(ev);
      this._unlockAudio();
      this.togglePause();
    };

    if (this._el.btnCamFp) this._el.btnCamFp.addEventListener('click', this._onClickFp);
    if (this._el.btnCamChase) this._el.btnCamChase.addEventListener('click', this._onClickChase);
    if (this._el.btnCamOrbit) this._el.btnCamOrbit.addEventListener('click', this._onClickOrbit);
    if (this._el.btnAudio) this._el.btnAudio.addEventListener('click', this._onClickAudio);
    if (this._el.btnPause) this._el.btnPause.addEventListener('click', this._onClickPause);

    this._onKeyDown = (e) => {
      if (!e || e.ctrlKey || e.metaKey || e.altKey) return;
      if (hudIsEditableTarget(e.target)) return;

      const key = e.key;
      if (key === '1') {
        this.setMode(CAMERA_MODES.FIRST_PERSON);
      } else if (key === '2') {
        this.setMode(CAMERA_MODES.CHASE);
      } else if (key === '3') {
        this.setMode(CAMERA_MODES.ORBIT);
      } else if (key === 'm' || key === 'M') {
        this._toggleAudioMute();
      } else if (e.code === 'Space' || key === ' ') {
        e.preventDefault();
        this.togglePause();
      }
    };
    window.addEventListener('keydown', this._onKeyDown);
  }

  _unlockAudio() {
    if (!this.audio) return;
    if (typeof this.audio.unlock === 'function') {
      try {
        this.audio.unlock();
      } catch (_) {
        // Ignore browser autoplay policy exceptions until valid gesture
      }
    }
  }

  _getAudioMuted() {
    if (!this.audio) return this._fallbackMuted;
    if (typeof this.audio.isMuted === 'function') return !!this.audio.isMuted();
    if (typeof this.audio.muted === 'boolean') return this.audio.muted;
    return this._fallbackMuted;
  }

  _toggleAudioMute() {
    if (!this.audio) {
      this._fallbackMuted = !this._fallbackMuted;
      this._syncAudioButton();
      return;
    }
    this._unlockAudio();
    if (typeof this.audio.toggleMute === 'function') {
      this.audio.toggleMute();
    } else if (typeof this.audio.setMuted === 'function') {
      this.audio.setMuted(!this._getAudioMuted());
    } else if (typeof this.audio.muted === 'boolean') {
      this.audio.muted = !this.audio.muted;
    } else {
      this._fallbackMuted = !this._fallbackMuted;
    }
    this._syncAudioButton();
  }

  _syncAudioButton() {
    const btn = this._el.btnAudio;
    if (!btn) return;
    const muted = this._getAudioMuted();
    if (this._lastAudioMuted === muted) return;
    this._lastAudioMuted = muted;

    btn.textContent = muted ? '🔇 已静音' : '🔊 音效开';
    btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    btn.classList.toggle('is-muted', muted);
  }

  _syncPauseButton() {
    const btn = this._el.btnPause;
    if (!btn) return;
    btn.textContent = this.paused ? '▶ 继续' : '⏸ 暂停';
    btn.setAttribute('aria-pressed', this.paused ? 'true' : 'false');
    btn.classList.toggle('is-paused', this.paused);
  }

  _syncModeButtons() {
    const pairs = [
      [this._el.btnCamFp, CAMERA_MODES.FIRST_PERSON],
      [this._el.btnCamChase, CAMERA_MODES.CHASE],
      [this._el.btnCamOrbit, CAMERA_MODES.ORBIT],
    ];
    for (let i = 0; i < pairs.length; i++) {
      const btn = pairs[i][0];
      const targetMode = pairs[i][1];
      if (!btn) continue;
      const isActive = this.mode === targetMode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }
  }

  setMode(mode) {
    if (!CAM_VALID_MODES.has(mode)) return;
    const prevMode = this.mode;
    this.mode = mode;

    if (this.controls) {
      this.controls.enabled = mode === CAMERA_MODES.ORBIT;
    }

    if (mode === CAMERA_MODES.CHASE) {
      this._snapChaseState();
    } else if (mode === CAMERA_MODES.ORBIT && prevMode !== CAMERA_MODES.ORBIT) {
      if (this.camera) {
        // Critical: reset up vector right-side up when leaving an inverted loop view
        this.camera.up.set(0, 1, 0);
        if (!this._orbitInitialized || !this._userMovedOrbit) {
          this.camera.position.copy(CAM_ORBIT_DEFAULT_POS);
          if (this.controls) {
            this.controls.target.copy(CAM_ORBIT_DEFAULT_TARGET);
          }
          this._savedOrbitPos.copy(CAM_ORBIT_DEFAULT_POS);
          this._savedOrbitTarget.copy(CAM_ORBIT_DEFAULT_TARGET);
          this._orbitInitialized = true;
        } else {
          this.camera.position.copy(this._savedOrbitPos);
          if (this.controls) {
            this.controls.target.copy(this._savedOrbitTarget);
          }
        }
        this._applyFov(CAM_ORBIT_FOV, 1.0);
        if (this.controls) {
          this.controls.update();
        } else {
          this.camera.lookAt(this._savedOrbitTarget);
        }
      }
    } else if (mode === CAMERA_MODES.FIRST_PERSON) {
      const tel = this.physics ? this.physics.getTelemetry() : null;
      this._updateFirstPersonCamera(0, 0, tel);
    }

    this._syncModeButtons();
  }

  getMode() {
    return this.mode;
  }

  togglePause() {
    this.setPaused(!this.paused);
    return this.paused;
  }

  setPaused(val) {
    this.paused = !!val;
    this._syncPauseButton();
  }

  isPaused() {
    return this.paused;
  }

  _applyFov(targetFov, alpha) {
    if (!this.camera) return;
    this._currentFov += (targetFov - this._currentFov) * camClamp(alpha, 0, 1);
    if (Math.abs(this.camera.fov - this._currentFov) > 0.015) {
      this.camera.fov = this._currentFov;
      this.camera.updateProjectionMatrix();
    }
  }

  /**
   * Computes desired Chase camera position & look-at target around Car 1,
   * pulling smoothly to the wide sunset-framed outer side during the 360° vertical loop.
   */
  _computeDesiredChase(tel, dt, snap = false) {
    if (!this.physics || !Array.isArray(this.physics.cars) || this.physics.cars.length === 0) {
      return false;
    }

    const leadSample = this.physics.cars[0];
    const car1Sample = this.physics.cars[1] || leadSample;
    const car1Pos = car1Sample.pos;
    const car1Tan = car1Sample.tangent;

    // Standard elevated chase behind & above Car 1 with subtle horizontal perspective offset
    this._chaseSide.crossVectors(this._worldUp, car1Tan);
    if (this._chaseSide.lengthSq() > 1e-5) {
      this._chaseSide.normalize();
    } else {
      this._chaseSide.set(1, 0, 0);
    }

    this._chaseTargetPos
      .copy(car1Pos)
      .addScaledVector(car1Tan, -15.5)
      .addScaledVector(this._worldUp, 7.2)
      .addScaledVector(this._chaseSide, 2.8);

    // Keep chase camera cleanly above water & park terrain
    if (this._chaseTargetPos.y < 4.8) {
      this._chaseTargetPos.y = 4.8;
    }

    this._chaseTargetLook
      .copy(leadSample.pos)
      .addScaledVector(leadSample.tangent, 2.8)
      .addScaledVector(this._worldUp, 1.0);

    // Gracefully swing wider to the outer (+X) spectator side during the 360° vertical loop
    // so the entire 4-car train is framed soaring upside-down with zero flip or gimbal whip!
    const inLoop = !!(tel && tel.sectionId === 'vertical_loop');
    if (snap) {
      this._chaseLoopBlend = inLoop ? 1.0 : 0.0;
    } else {
      const targetBlend = inLoop ? 1.0 : 0.0;
      const blendRate = inLoop ? 3.2 : 2.6;
      const blendAlpha = dt > 0 ? 1.0 - Math.exp(-dt * blendRate) : 1.0;
      this._chaseLoopBlend += (targetBlend - this._chaseLoopBlend) * blendAlpha;
    }

    if (this._chaseLoopBlend > 0.001) {
      this._chaseLoopPos.set(car1Pos.x + 28.0, Math.max(car1Pos.y + 8.0, 18.0), car1Pos.z - 14.0);
      this._chaseLoopLook.set(car1Pos.x, car1Pos.y + 1.2, car1Pos.z);

      this._chaseTargetPos.lerp(this._chaseLoopPos, this._chaseLoopBlend);
      this._chaseTargetLook.lerp(this._chaseLoopLook, this._chaseLoopBlend);
    }

    return true;
  }

  _snapChaseState() {
    const tel = this.physics ? this.physics.getTelemetry() : null;
    if (!this._computeDesiredChase(tel, 0, true)) return;

    this._chasePos.copy(this._chaseTargetPos);
    this._chaseLook.copy(this._chaseTargetLook);
    this._chaseInitialized = true;

    if (this.camera) {
      this.camera.position.copy(this._chasePos);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this._chaseLook);
      this._applyFov(CAM_CHASE_FOV, 1.0);
    }
  }

  _updateFirstPersonCamera(timeSec, dt, tel) {
    if (!this.camera || !this.train || !this.physics || !this.train.cars || !this.train.cars[0]) {
      return;
    }

    const lead = this.train.cars[0];
    lead.updateMatrixWorld(true);
    const leadSample = this.physics.cars[0];
    if (!leadSample) return;

    const targetFov = tel && Number.isFinite(tel.targetFov) ? tel.targetFov : CAM_FP_DEFAULT_FOV;
    const fovAlpha = dt > 0 ? 1.0 - Math.exp(-dt * 6.5) : 1.0;
    this._applyFov(targetFov, fovAlpha);

    this._fpEyeWorld.copy(this.train.frontEyeLocalPos).applyMatrix4(lead.matrixWorld);
    this._fpLookWorld.copy(this.train.frontLookLocalOffset).applyMatrix4(lead.matrixWorld);

    // Subtle velocity & G-load micro-shake (strictly zero when paused or in station)
    const shakeIntensity =
      !this.paused && tel && tel.sectionId !== 'station' ? tel.shakeIntensity || 0 : 0;
    const shakeAmp = shakeIntensity * 0.032;
    if (shakeAmp > 0.0005) {
      const sx = (Math.sin(timeSec * 37.3) + 0.5 * Math.sin(timeSec * 61.7)) * shakeAmp;
      const sy = (Math.cos(timeSec * 43.1) + 0.5 * Math.cos(timeSec * 73.9)) * shakeAmp;
      this._fpEyeWorld
        .addScaledVector(leadSample.right, sx)
        .addScaledVector(leadSample.normal, sy);
    }

    // Align directly with continuous track normal -> zero 180° flip across the 360° vertical loop
    this.camera.position.copy(this._fpEyeWorld);
    this.camera.up.copy(leadSample.normal);
    this.camera.lookAt(this._fpLookWorld);
  }

  _updateChaseCamera(dt, tel) {
    if (!this.camera) return;

    const fovAlpha = dt > 0 ? 1.0 - Math.exp(-dt * 5.0) : 1.0;
    this._applyFov(CAM_CHASE_FOV, fovAlpha);

    if (!this._chaseInitialized) {
      this._snapChaseState();
      return;
    }

    if (!this._computeDesiredChase(tel, dt, false)) return;

    if (this._chasePos.distanceToSquared(this._chaseTargetPos) > 8100) {
      this._chasePos.copy(this._chaseTargetPos);
      this._chaseLook.copy(this._chaseTargetLook);
    } else {
      const damp = dt > 0 ? 1.0 - Math.exp(-dt * 6.5) : 1.0;
      this._chasePos.lerp(this._chaseTargetPos, damp);
      this._chaseLook.lerp(this._chaseTargetLook, damp);
    }

    this.camera.position.copy(this._chasePos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this._chaseLook);
  }

  _updateOrbitCamera(dt) {
    if (!this.camera) return;

    const fovAlpha = dt > 0 ? 1.0 - Math.exp(-dt * 5.0) : 1.0;
    this._applyFov(CAM_ORBIT_FOV, fovAlpha);
    this.camera.up.set(0, 1, 0);

    if (this.controls) {
      this.controls.update();
      this._savedOrbitPos.copy(this.camera.position);
      this._savedOrbitTarget.copy(this.controls.target);
    }
  }

  _pushGHistorySample(gVal, dt) {
    if (this.paused) return;

    if (dt <= 0) {
      this._gHistory[this._gHistoryHead] = gVal;
      return;
    }

    this._gSampleAccum += dt;
    while (this._gSampleAccum >= HUD_SPARKLINE_INTERVAL) {
      this._gSampleAccum -= HUD_SPARKLINE_INTERVAL;
      this._gHistoryHead = (this._gHistoryHead + 1) % HUD_SPARKLINE_CAPACITY;
      this._gHistory[this._gHistoryHead] = gVal;
    }
  }

  _renderSparkline(currentG, isInverted) {
    const ctx = this._sparkCtx;
    if (!ctx) return;

    const w = HUD_SPARKLINE_WIDTH;
    const h = HUD_SPARKLINE_HEIGHT;
    const plotLeft = 3;
    const plotRight = w - 26;
    const plotWidth = plotRight - plotLeft;

    ctx.clearRect(0, 0, w, h);

    // Draw translucent reference guide lines (0G airtime, 1G level, 3.5G high-G)
    const refs = [
      { g: 3.5, label: '3.5G', color: 'rgba(255, 96, 118, 0.34)', text: 'rgba(255, 146, 160, 0.72)' },
      { g: 1.0, label: '1G',   color: 'rgba(255, 224, 184, 0.22)', text: 'rgba(255, 224, 192, 0.62)' },
      { g: 0.0, label: '0G',   color: 'rgba(75, 243, 255, 0.30)',  text: 'rgba(110, 244, 255, 0.72)' },
    ];

    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.font = '600 8.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';

    for (let i = 0; i < refs.length; i++) {
      const ref = refs[i];
      const y = Math.round(hudGToY(ref.g, h)) + 0.5;
      ctx.strokeStyle = ref.color;
      ctx.beginPath();
      ctx.moveTo(plotLeft, y);
      ctx.lineTo(plotRight, y);
      ctx.stroke();

      ctx.fillStyle = ref.text;
      ctx.fillText(ref.label, w - 2, y);
    }
    ctx.restore();

    // Build translucent area fill beneath the sparkline trace
    const stepX = plotWidth / (HUD_SPARKLINE_CAPACITY - 1);
    const baseY = hudGToY(0.0, h);

    ctx.save();
    ctx.beginPath();
    let lastX = plotLeft;
    let lastY = hudGToY(currentG, h);

    for (let i = 0; i < HUD_SPARKLINE_CAPACITY; i++) {
      const idx = (this._gHistoryHead + 1 + i) % HUD_SPARKLINE_CAPACITY;
      const sampleG = i === HUD_SPARKLINE_CAPACITY - 1 ? currentG : this._gHistory[idx];
      const x = plotLeft + i * stepX;
      const y = hudGToY(sampleG, h);
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
      lastX = x;
      lastY = y;
    }
    ctx.lineTo(lastX, baseY);
    ctx.lineTo(plotLeft, baseY);
    ctx.closePath();
    ctx.fillStyle = this._sparkFillGradient || 'rgba(255, 190, 120, 0.14)';
    ctx.fill();

    // Draw crisp open G-load colored trace cleanly on top of the fill
    ctx.beginPath();
    for (let i = 0; i < HUD_SPARKLINE_CAPACITY; i++) {
      const idx = (this._gHistoryHead + 1 + i) % HUD_SPARKLINE_CAPACITY;
      const sampleG = i === HUD_SPARKLINE_CAPACITY - 1 ? currentG : this._gHistory[idx];
      const x = plotLeft + i * stepX;
      const y = hudGToY(sampleG, h);
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = this._sparkGradient || '#ffd48a';
    ctx.stroke();

    // Glowing current-value endpoint dot
    const dotColor = hudDotColorForG(currentG, isInverted);
    ctx.beginPath();
    ctx.arc(lastX, lastY, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = dotColor;
    ctx.globalAlpha = 0.28;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(lastX, lastY, 2.7, 0, Math.PI * 2);
    ctx.globalAlpha = 1.0;
    ctx.fillStyle = dotColor;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(lastX, lastY, 1.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.restore();
  }

  _updateHud(dt, tel) {
    if (!tel) return;

    const leadSample = this.physics && this.physics.cars ? this.physics.cars[0] : null;
    const gDisplay = Number.isFinite(tel.smoothedGNormal) ? tel.smoothedGNormal : tel.gNormal;
    const isInverted = !!(leadSample && leadSample.normal && leadSample.normal.y < -0.25);

    // 1. Speed & progress bar
    if (this._el.speed) {
      this._el.speed.textContent = tel.speedKmh.toFixed(1);
    }
    if (this._el.speedBar) {
      const pct = camClamp((tel.speedKmh / 128.0) * 100.0, 4.0, 100.0);
      this._el.speedBar.style.width = `${pct.toFixed(1)}%`;
    }

    // 2. Altitude
    if (this._el.altitude) {
      this._el.altitude.textContent = tel.altitudeM.toFixed(1);
    }

    // 3. Normal G-Force, dynamic state badge & session peaks
    const gState = hudClassifyGState(gDisplay, tel, isInverted);
    if (this._el.gforce) {
      this._el.gforce.textContent = hudFormatG(gDisplay);
      hudApplyGClass(this._el.gforce, gState.cls);
    }
    if (this._el.gforceBadge) {
      this._el.gforceBadge.textContent = gState.label;
      hudApplyGClass(this._el.gforceBadge, gState.cls);
    }
    if (this._el.gforcePeak) {
      const peakPos = Number.isFinite(tel.peakPositiveG) ? tel.peakPositiveG : gDisplay;
      const peakMin = Number.isFinite(tel.minG) ? tel.minG : gDisplay;
      this._el.gforcePeak.textContent = `峰值 ${hudFormatG(peakPos)} · 最低 ${hudFormatG(peakMin)}`;
    }

    // 4. Live section announcer & glowing dot
    if (tel.sectionId !== this._lastSectionId) {
      this._lastSectionId = tel.sectionId;
      if (this._el.sectionName) {
        this._el.sectionName.textContent = tel.sectionName || '发车站台';
      }
      if (this._el.sectionEn) {
        this._el.sectionEn.textContent = tel.sectionEn || 'Station';
      }
      if (this._el.sectionDot && tel.sectionColor) {
        this._el.sectionDot.style.backgroundColor = tel.sectionColor;
        this._el.sectionDot.style.boxShadow = `0 0 10px ${tel.sectionColor}, 0 0 18px ${tel.sectionColor}`;
      }
      if (this._el.sectionPill) {
        this._el.sectionPill.classList.add('section-pulse');
        if (this._sectionPulseTimer) clearTimeout(this._sectionPulseTimer);
        this._sectionPulseTimer = setTimeout(() => {
          if (this._el.sectionPill) {
            this._el.sectionPill.classList.remove('section-pulse');
          }
        }, 550);
      }
    }

    // 5. Lap indicator (1-indexed for riders)
    const lapDisplay = (Number.isFinite(tel.lapCount) ? tel.lapCount : 0) + 1;
    if (lapDisplay !== this._lastLapDisplay) {
      this._lastLapDisplay = lapDisplay;
      if (this._el.lap) {
        this._el.lap.textContent = `第 ${lapDisplay} 圈`;
      }
    }

    // 6. Audio mute button state sync
    this._syncAudioButton();

    // 7. Rolling G-force sparkline
    this._pushGHistorySample(gDisplay, dt);
    this._renderSparkline(gDisplay, isInverted);
  }

  update(timeSec = 0, dt = 0) {
    const safeDt = Number.isFinite(dt) ? camClamp(dt, 0, 0.1) : 0;
    const tel = this.physics ? this.physics.getTelemetry() : null;

    if (this.mode === CAMERA_MODES.FIRST_PERSON) {
      this._updateFirstPersonCamera(timeSec, safeDt, tel);
    } else if (this.mode === CAMERA_MODES.CHASE) {
      this._updateChaseCamera(safeDt, tel);
    } else if (this.mode === CAMERA_MODES.ORBIT) {
      this._updateOrbitCamera(safeDt);
    }

    this._updateHud(safeDt, tel);
  }

  dispose() {
    window.removeEventListener('pointerdown', this._onUnlockGesture);
    window.removeEventListener('keydown', this._onUnlockGesture);
    window.removeEventListener('keydown', this._onKeyDown);

    if (this._el.btnCamFp) this._el.btnCamFp.removeEventListener('click', this._onClickFp);
    if (this._el.btnCamChase) this._el.btnCamChase.removeEventListener('click', this._onClickChase);
    if (this._el.btnCamOrbit) this._el.btnCamOrbit.removeEventListener('click', this._onClickOrbit);
    if (this._el.btnAudio) this._el.btnAudio.removeEventListener('click', this._onClickAudio);
    if (this._el.btnPause) this._el.btnPause.removeEventListener('click', this._onClickPause);

    if (this.controls && this._onControlsStart) {
      this.controls.removeEventListener('start', this._onControlsStart);
    }
    if (this._sectionPulseTimer) {
      clearTimeout(this._sectionPulseTimer);
      this._sectionPulseTimer = null;
    }
  }
}
