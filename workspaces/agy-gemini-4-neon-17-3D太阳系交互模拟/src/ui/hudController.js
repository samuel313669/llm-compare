/**
 * 3D 太阳系全景交互探索器 — 科幻 HUD、3D 标签投影、射线拾取与平滑镜头追踪控制器
 *
 * 构建顶部星历状态栏、左侧天体快捷导航、右侧毛玻璃天文百科卡片、
 * 底部时空控制坞与动态 3D-to-2D 名称标签层，并协调 OrbitControls
 * 实现流畅的飞向聚焦插值与任意流速（含倒流）下的零漂移公转持续追踪。
 */

import * as THREE from 'three';
import { CELESTIAL_BODIES, SIMULATION_CONFIG, getBodyById } from '../data/solarData.js';

const HUD_BASE_EPOCH_MS = Date.UTC(2026, 0, 1);
const HUD_MS_PER_DAY = 86400000;
const HUD_TRANSITION_DURATION = 1.05;
const HUD_CLICK_DRAG_THRESHOLD = 6;
const HUD_SPEED_PRESETS = [
  { value: -5, label: '-5x' },
  { value: -1, label: '-1x' },
  { value: 0.1, label: '0.1x' },
  { value: 1, label: '1x' },
  { value: 5, label: '5x' },
  { value: 10, label: '10x' },
];

const HUD_ICONS = {
  brand:
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"></circle><ellipse cx="12" cy="12" rx="10.2" ry="4.4" transform="rotate(-24 12 12)"></ellipse><circle cx="19.6" cy="8.6" r="1.45" fill="#7dd3fc" stroke="none"></circle></svg>',
  pause:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4.2" height="16" rx="1.2"></rect><rect x="13.8" y="4" width="4.2" height="16" rx="1.2"></rect></svg>',
  play:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M7.5 4.8c0-.9.98-1.45 1.75-.98l11.2 6.8a1.15 1.15 0 0 1 0 1.96l-11.2 6.8c-.77.47-1.75-.08-1.75-.98V4.8z"></path></svg>',
  reverse:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path><path d="M3 3v5h5"></path><polyline points="12 7 12 12 9 14"></polyline></svg>',
  orbits:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="12" rx="10" ry="4.8" transform="rotate(-24 12 12)"></ellipse><circle cx="12" cy="12" r="2.3" fill="currentColor" stroke="none"></circle><circle cx="19.3" cy="8.8" r="1.4" fill="currentColor" stroke="none"></circle></svg>',
  labels:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><circle cx="7" cy="7" r="1.3" fill="currentColor" stroke="none"></circle></svg>',
  overview:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><ellipse cx="12" cy="12" rx="4" ry="9"></ellipse><line x1="3" y1="12" x2="21" y2="12"></line></svg>',
  close:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>',
};

/**
 * 将相对 2026-01-01 的模拟地球天数格式化为 YYYY年MM月DD日。
 * @param {number} roundedDays
 * @returns {string}
 */
function formatHudEarthDate(roundedDays) {
  const safeDays = Number.isFinite(roundedDays) ? roundedDays : 0;
  const date = new Date(HUD_BASE_EPOCH_MS + safeDays * HUD_MS_PER_DAY);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const yearStr = year < 0 ? `公元前${Math.abs(year)}` : String(year).padStart(4, '0');
  return `${yearStr}年${month}月${day}日`;
}

/**
 * 计算聚焦某个天体时的理想受光 3/4 构图相机偏移向量（以天体世界坐标为原点）。
 * 针对太阳、土星（充分展示卡西尼环缝而非侧视）、天王星（展示 97.8° 竖直光环）与地球做专门构图优化。
 * @param {object} body
 * @param {THREE.Vector3} worldPos
 * @returns {THREE.Vector3}
 */
function computeHudFocusOffset(body, worldPos) {
  const focusDist = body.focusDistance || Math.max(8, body.radius * 4);

  if (body.id === 'sun') {
    return new THREE.Vector3(0, focusDist * 0.22, focusDist * 0.975);
  }

  const dirFromSun =
    worldPos.lengthSq() > 0.01 ? worldPos.clone().normalize() : new THREE.Vector3(0, 0, 1);

  const side = new THREE.Vector3(-dirFromSun.z, 0, dirFromSun.x);
  if (side.lengthSq() < 1e-6) {
    side.set(1, 0, 0);
  } else {
    side.normalize();
  }

  let elev = body.focusElevation || 0.3;
  let radialWeight = -0.42;
  let sideWeight = 0.84;

  if (body.id === 'saturn') {
    elev = 0.68;
  } else if (body.id === 'uranus') {
    elev = 0.38;
    radialWeight = -0.58;
    sideWeight = 0.74;
  } else if (body.id === 'earth') {
    elev = 0.3;
  }

  const up = new THREE.Vector3(0, 1, 0);
  const candPos = new THREE.Vector3()
    .addScaledVector(dirFromSun, radialWeight)
    .addScaledVector(side, sideWeight)
    .addScaledVector(up, elev)
    .normalize();

  // 对具有显著倾角与星环的行星，在等价受光的左右 3/4 半球中选择与星环法线夹角更开阔的一侧
  if (body.id === 'saturn' || body.id === 'uranus') {
    const tiltRad = THREE.MathUtils.degToRad(body.axialTilt || 0);
    const ringNormal = new THREE.Vector3(-Math.sin(tiltRad), Math.cos(tiltRad), 0).normalize();
    const candNeg = new THREE.Vector3()
      .addScaledVector(dirFromSun, radialWeight)
      .addScaledVector(side, -sideWeight)
      .addScaledVector(up, elev)
      .normalize();

    if (Math.abs(candNeg.dot(ringNormal)) > Math.abs(candPos.dot(ringNormal))) {
      return candNeg.multiplyScalar(focusDist);
    }
  }

  return candPos.multiplyScalar(focusDist);
}

/**
 * 创建 3D 太阳系交互探索器 HUD 与镜头追踪控制器。
 *
 * @param {object} params
 * @param {object} params.solarScene createSolarSystemScene() 返回的场景句柄
 * @param {object} params.controls Three.js OrbitControls 实例
 * @param {object} params.simState 共享模拟状态 { paused, speed, simDays, orbitsVisible, labelsVisible }
 * @param {HTMLElement} params.hudRoot HUD 挂载容器 (#hud-root)
 * @param {HTMLElement} params.labelsLayer 3D 悬浮名称标签容器 (#labels-layer)
 */
export function createHudController({ solarScene, controls, simState, hudRoot, labelsLayer }) {
  const hudContainer = hudRoot || document.getElementById('hud-root');
  const labelsContainer = labelsLayer || document.getElementById('labels-layer');
  const canvas = solarScene.renderer.domElement;

  // Normalize initial simState fields safely
  simState.paused = Boolean(simState.paused);
  if (!Number.isFinite(simState.speed)) {
    simState.speed = SIMULATION_CONFIG.defaultSpeed;
  }
  if (!Number.isFinite(simState.simDays)) {
    simState.simDays = 0;
  }
  if (typeof simState.orbitsVisible !== 'boolean') {
    simState.orbitsVisible = true;
  }
  if (typeof simState.labelsVisible !== 'boolean') {
    simState.labelsVisible = true;
  }

  // ============================================================================
  // Internal Controller State & Reusable Scratch Math Objects
  // ============================================================================

  let focusedId = null;
  let hoveredId = null;
  let uiHoveredId = null;
  const prevFocusWorldPos = new THREE.Vector3();
  let hasPrevFocusPos = false;
  let transition = null;
  let lastRenderedDay = null;

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const tmpWorldPos = new THREE.Vector3();
  const tmpDelta = new THREE.Vector3();
  const tmpProjVec = new THREE.Vector3();
  const overviewCamPosVec = new THREE.Vector3(...SIMULATION_CONFIG.overviewCameraPos);
  const overviewTargetVec = new THREE.Vector3(...SIMULATION_CONFIG.overviewTarget);

  let isPointerDown = false;
  let activePointerId = null;
  let pointerDownX = 0;
  let pointerDownY = 0;

  // ============================================================================
  // Build Sci-Fi HUD DOM inside hudRoot
  // ============================================================================

  const navButtonsHtml = CELESTIAL_BODIES.map((body) => {
    const moonClass = body.id === 'moon' ? ' is-moon' : '';
    return (
      `<button type="button" class="planet-nav-btn${moonClass}" data-body-id="${body.id}" ` +
      `style="--planet-accent: ${body.accentColor}" title="聚焦查看${body.nameZh} (${body.nameEn})">` +
      `<span class="planet-dot" aria-hidden="true"></span>` +
      `<span class="planet-nav-name">${body.nameZh}</span>` +
      `</button>`
    );
  }).join('');

  const speedChipsHtml = HUD_SPEED_PRESETS.map(
    (preset) =>
      `<button type="button" class="speed-chip" data-speed="${preset.value}">${preset.label}</button>`
  ).join('');

  if (hudContainer) {
    hudContainer.innerHTML = `
      <header class="hud-topbar">
        <div class="brand-group hud-brand">
          <div class="brand-icon" aria-hidden="true">${HUD_ICONS.brand}</div>
          <div>
            <span class="brand-title">3D 太阳系全景交互探索器</span>
            <span class="brand-sub">SOLAR SYSTEM EXPLORER</span>
          </div>
        </div>
        <div class="telemetry-strip">
          <span id="sim-date-display">2026年01月01日</span>
          <span id="sim-status-badge" class="is-running">正向 1.0x</span>
        </div>
      </header>

      <div class="hud-hint" id="hud-hint">拖拽旋转 · 滚轮缩放 · 点击天体聚焦</div>

      <nav class="planet-nav" aria-label="天体导航">
        <div class="planet-nav-title">天体导航</div>
        <div class="planet-nav-list">${navButtonsHtml}</div>
      </nav>

      <aside id="info-card" class="info-card" aria-hidden="true" aria-label="天文百科卡片">
        <div class="info-card-accent" aria-hidden="true"></div>
        <div class="info-card-header">
          <span id="info-category" class="info-category"></span>
          <button type="button" id="btn-card-close" aria-label="关闭百科卡片并返回全景" title="返回全景 (ESC)">${HUD_ICONS.close}</button>
          <div class="info-title-row">
            <h2 id="info-name-zh"></h2>
            <span id="info-name-en"></span>
          </div>
        </div>
        <p id="info-description"></p>
        <div class="info-stats-grid">
          <div class="stat-tile">
            <span class="stat-label">直径</span>
            <span class="stat-value" id="stat-diameter"></span>
          </div>
          <div class="stat-tile">
            <span class="stat-label">距日距离</span>
            <span class="stat-value" id="stat-distance"></span>
          </div>
          <div class="stat-tile">
            <span class="stat-label">公转周期</span>
            <span class="stat-value" id="stat-orbital-period"></span>
          </div>
          <div class="stat-tile">
            <span class="stat-label">表面温度</span>
            <span class="stat-value" id="stat-surface-temp"></span>
          </div>
          <div class="stat-tile">
            <span class="stat-label">自转周期</span>
            <span class="stat-value" id="stat-rotation-period"></span>
          </div>
          <div class="stat-tile">
            <span class="stat-label">轴倾角</span>
            <span class="stat-value" id="stat-axial-tilt"></span>
          </div>
        </div>
        <div class="info-funfact">
          <div class="info-funfact-title">趣味冷知识</div>
          <p id="info-funfact-text"></p>
        </div>
        <div class="info-related-wrap" hidden>
          <button type="button" id="btn-related-body" class="btn-related-body" hidden></button>
        </div>
        <div class="info-card-actions">
          <button type="button" id="btn-return-overview">返回全景 <span class="kbd-hint">ESC</span></button>
        </div>
      </aside>

      <div class="control-dock" role="toolbar" aria-label="时空模拟控制栏">
        <button type="button" id="btn-play-pause" class="dock-btn" aria-pressed="false" title="暂停 / 播放 (Space)">
          <span class="dock-btn-icon">${HUD_ICONS.pause}</span>
          <span class="dock-btn-label">暂停</span>
        </button>

        <span class="dock-divider" aria-hidden="true"></span>

        <div class="speed-control">
          <button type="button" id="btn-reverse" class="dock-btn" aria-pressed="false" title="切换时间流向 / 时光倒流">
            <span class="dock-btn-icon">${HUD_ICONS.reverse}</span>
            <span class="dock-btn-label">倒流</span>
          </button>
          <div class="speed-slider-wrap">
            <input type="range" id="speed-slider" min="${SIMULATION_CONFIG.minSpeed}" max="${SIMULATION_CONFIG.maxSpeed}" step="0.1" value="${SIMULATION_CONFIG.defaultSpeed}" aria-label="时间流速" />
            <span id="speed-value">1.0x</span>
          </div>
          <div class="speed-presets">${speedChipsHtml}</div>
        </div>

        <span class="dock-divider" aria-hidden="true"></span>

        <button type="button" id="btn-toggle-orbits" class="dock-btn is-active" aria-pressed="true" title="显示 / 隐藏公转轨道线">
          <span class="dock-btn-icon">${HUD_ICONS.orbits}</span>
          <span class="dock-btn-label">轨道线</span>
        </button>

        <button type="button" id="btn-toggle-labels" class="dock-btn is-active" aria-pressed="true" title="显示 / 隐藏悬浮名称标签">
          <span class="dock-btn-icon">${HUD_ICONS.labels}</span>
          <span class="dock-btn-label">名称标签</span>
        </button>

        <button type="button" id="btn-dock-overview" class="dock-btn" title="返回太阳系全景视角 (ESC)">
          <span class="dock-btn-icon">${HUD_ICONS.overview}</span>
          <span class="dock-btn-label">全景</span>
        </button>
      </div>
    `;
  }

  // Query cached HUD element references
  const simDateDisplayEl = hudContainer.querySelector('#sim-date-display');
  const simStatusBadgeEl = hudContainer.querySelector('#sim-status-badge');
  const hudHintEl = hudContainer.querySelector('.hud-hint');

  const infoCardEl = hudContainer.querySelector('#info-card');
  const infoCategoryEl = hudContainer.querySelector('#info-category');
  const infoNameZhEl = hudContainer.querySelector('#info-name-zh');
  const infoNameEnEl = hudContainer.querySelector('#info-name-en');
  const infoDescriptionEl = hudContainer.querySelector('#info-description');
  const statDiameterEl = hudContainer.querySelector('#stat-diameter');
  const statDistanceEl = hudContainer.querySelector('#stat-distance');
  const statOrbitalPeriodEl = hudContainer.querySelector('#stat-orbital-period');
  const statSurfaceTempEl = hudContainer.querySelector('#stat-surface-temp');
  const statRotationPeriodEl = hudContainer.querySelector('#stat-rotation-period');
  const statAxialTiltEl = hudContainer.querySelector('#stat-axial-tilt');
  const infoFunfactTextEl = hudContainer.querySelector('#info-funfact-text');
  const infoRelatedWrapEl = hudContainer.querySelector('.info-related-wrap');
  const btnRelatedBodyEl = hudContainer.querySelector('#btn-related-body');
  const btnCardCloseEl = hudContainer.querySelector('#btn-card-close');
  const btnReturnOverviewEl = hudContainer.querySelector('#btn-return-overview');

  const btnPlayPauseEl = hudContainer.querySelector('#btn-play-pause');
  const btnPlayPauseIconEl = btnPlayPauseEl.querySelector('.dock-btn-icon');
  const btnPlayPauseLabelEl = btnPlayPauseEl.querySelector('.dock-btn-label');
  const btnReverseEl = hudContainer.querySelector('#btn-reverse');
  const speedSliderWrapEl = hudContainer.querySelector('.speed-slider-wrap');
  const speedSliderEl = hudContainer.querySelector('#speed-slider');
  const speedValueEl = hudContainer.querySelector('#speed-value');
  const speedChipEls = Array.from(hudContainer.querySelectorAll('.speed-chip'));
  const btnToggleOrbitsEl = hudContainer.querySelector('#btn-toggle-orbits');
  const btnToggleLabelsEl = hudContainer.querySelector('#btn-toggle-labels');
  const btnDockOverviewEl = hudContainer.querySelector('#btn-dock-overview');

  const navBtnById = new Map();
  hudContainer.querySelectorAll('.planet-nav-btn').forEach((btn) => {
    navBtnById.set(btn.dataset.bodyId, btn);
  });

  // ============================================================================
  // Build Floating 3D-to-2D Labels inside labelsLayer
  // ============================================================================

  const labelElById = new Map();
  if (labelsContainer) {
    labelsContainer.innerHTML = '';
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < CELESTIAL_BODIES.length; i++) {
      const body = CELESTIAL_BODIES[i];
      const labelBtn = document.createElement('button');
      labelBtn.type = 'button';
      labelBtn.className = body.id === 'moon' ? 'planet-label is-moon' : 'planet-label';
      labelBtn.dataset.bodyId = body.id;
      labelBtn.style.setProperty('--planet-accent', body.accentColor);
      labelBtn.innerHTML =
        `<span class="planet-label-dot" aria-hidden="true"></span>` +
        `<span class="planet-label-name">${body.nameZh}</span>`;

      labelBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        focusBody(body.id);
      });
      labelBtn.addEventListener('pointerenter', () => {
        uiHoveredId = body.id;
        syncOrbitHighlight();
      });
      labelBtn.addEventListener('pointerleave', () => {
        if (uiHoveredId === body.id) {
          uiHoveredId = null;
          syncOrbitHighlight();
        }
      });

      labelElById.set(body.id, labelBtn);
      fragment.appendChild(labelBtn);
    }
    labelsContainer.appendChild(fragment);
  }

  // ============================================================================
  // HUD Visual Synchronization Helpers
  // ============================================================================

  function syncOrbitHighlight() {
    solarScene.highlightOrbit(focusedId, uiHoveredId || hoveredId);
  }

  function syncDateDisplay() {
    const roundedDays = Math.round(Number.isFinite(simState.simDays) ? simState.simDays : 0);
    if (roundedDays !== lastRenderedDay) {
      lastRenderedDay = roundedDays;
      simDateDisplayEl.textContent = formatHudEarthDate(roundedDays);
    }
  }

  function syncStatusBadge() {
    simStatusBadgeEl.classList.remove('is-running', 'is-reverse', 'is-paused');
    if (simState.paused) {
      simStatusBadgeEl.classList.add('is-paused');
      simStatusBadgeEl.textContent = '已暂停';
    } else if (simState.speed < 0) {
      simStatusBadgeEl.classList.add('is-reverse');
      simStatusBadgeEl.textContent = `时光倒流 ${simState.speed.toFixed(1)}x`;
    } else if (simState.speed === 0) {
      simStatusBadgeEl.classList.add('is-paused');
      simStatusBadgeEl.textContent = '静止 0.0x';
    } else {
      simStatusBadgeEl.classList.add('is-running');
      simStatusBadgeEl.textContent = `正向 ${simState.speed.toFixed(1)}x`;
    }
  }

  function syncNavSelection() {
    for (const [id, btn] of navBtnById.entries()) {
      const isActive = id === focusedId;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }
    btnDockOverviewEl.classList.toggle('is-active', focusedId === null);
  }

  function populateInfoCard(body) {
    infoCardEl.style.setProperty('--card-accent', body.accentColor);
    infoCategoryEl.textContent = body.category;
    infoNameZhEl.textContent = body.nameZh;
    infoNameEnEl.textContent = body.nameEn;
    infoDescriptionEl.textContent = body.description;

    const stats = body.stats || {};
    statDiameterEl.textContent = stats.diameter || '—';
    statDistanceEl.textContent = stats.distanceFromSun || '—';
    statOrbitalPeriodEl.textContent = stats.orbitalPeriod || '—';
    statSurfaceTempEl.textContent = stats.surfaceTemp || '—';
    statRotationPeriodEl.textContent = stats.rotationPeriod || '—';
    statAxialTiltEl.textContent = stats.axialTilt || '—';
    infoFunfactTextEl.textContent = body.funFact || '';

    if (body.id === 'earth') {
      btnRelatedBodyEl.textContent = '探索天然卫星：月球 ↗';
      btnRelatedBodyEl.dataset.targetId = 'moon';
      btnRelatedBodyEl.hidden = false;
      infoRelatedWrapEl.hidden = false;
    } else if (body.id === 'moon') {
      btnRelatedBodyEl.textContent = '返回母星：地球 ↗';
      btnRelatedBodyEl.dataset.targetId = 'earth';
      btnRelatedBodyEl.hidden = false;
      infoRelatedWrapEl.hidden = false;
    } else {
      btnRelatedBodyEl.textContent = '';
      delete btnRelatedBodyEl.dataset.targetId;
      btnRelatedBodyEl.hidden = true;
      infoRelatedWrapEl.hidden = true;
    }

    infoCardEl.classList.add('is-open');
    infoCardEl.setAttribute('aria-hidden', 'false');
    hudHintEl.classList.add('is-hidden');
  }

  function closeInfoCard() {
    infoCardEl.classList.remove('is-open');
    infoCardEl.setAttribute('aria-hidden', 'true');
    hudHintEl.classList.remove('is-hidden');
  }

  // ============================================================================
  // Camera Distance Bounds & Smooth Transition Management
  // ============================================================================

  function flushControlsMomentum() {
    const prevDamping = controls.enableDamping;
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = prevDamping;
  }

  function applyFocusDistanceLimits(body, preserveCurrentDist = false) {
    if (!body) return;
    const targetMin = Math.max(1.8, body.radius * 1.65);
    const targetMax = Math.max(body.focusDistance * 6, 110);
    if (preserveCurrentDist) {
      const curDist = solarScene.camera.position.distanceTo(controls.target);
      controls.minDistance = Math.min(targetMin, Math.max(1.2, curDist * 0.85));
      controls.maxDistance = Math.max(targetMax, curDist * 1.15);
    } else {
      controls.minDistance = targetMin;
      controls.maxDistance = targetMax;
    }
  }

  function applyOverviewDistanceLimits(preserveCurrentDist = false) {
    if (preserveCurrentDist) {
      const curDist = solarScene.camera.position.distanceTo(controls.target);
      controls.minDistance = Math.min(8, Math.max(1.2, curDist * 0.85));
      controls.maxDistance = Math.max(680, curDist * 1.15);
    } else {
      controls.minDistance = 8;
      controls.maxDistance = 680;
    }
  }

  function relaxTransitionDistanceLimits() {
    const curDist = solarScene.camera.position.distanceTo(controls.target);
    controls.minDistance = Math.min(1.5, Math.max(0.5, curDist * 0.5));
    controls.maxDistance = Math.max(900, curDist * 1.5);
  }

  // Cancel active camera fly-to ONLY when user explicitly initiates pointer/wheel drag on OrbitControls,
  // while preserving focusedId continuous orbital tracking!
  controls.addEventListener('start', () => {
    if (!transition) return;

    const cancelledMode = transition.mode;
    transition = null;

    if (cancelledMode === 'focus' && focusedId) {
      const body = getBodyById(focusedId);
      solarScene.getBodyWorldPosition(focusedId, prevFocusWorldPos);
      hasPrevFocusPos = true;
      applyFocusDistanceLimits(body, true);
    } else {
      applyOverviewDistanceLimits(true);
    }
  });

  // ============================================================================
  // Public Navigation API: focusBody & returnToOverview
  // ============================================================================

  function focusBody(bodyId) {
    const body = getBodyById(bodyId);
    if (!body) return false;

    flushControlsMomentum();

    focusedId = body.id;
    const worldPos = solarScene.getBodyWorldPosition(body.id, new THREE.Vector3());
    prevFocusWorldPos.copy(worldPos);
    hasPrevFocusPos = true;

    const endOffset = computeHudFocusOffset(body, worldPos);
    const endCamPos = worldPos.clone().add(endOffset);
    const endTarget = worldPos.clone();

    transition = {
      mode: 'focus',
      bodyId: body.id,
      elapsed: 0,
      duration: HUD_TRANSITION_DURATION,
      startCamPos: solarScene.camera.position.clone(),
      startTarget: controls.target.clone(),
      endOffset,
      endCamPos,
      endTarget,
    };

    relaxTransitionDistanceLimits();
    populateInfoCard(body);
    syncNavSelection();
    syncOrbitHighlight();
    return true;
  }

  function returnToOverview() {
    flushControlsMomentum();

    focusedId = null;
    hasPrevFocusPos = false;

    transition = {
      mode: 'overview',
      bodyId: null,
      elapsed: 0,
      duration: HUD_TRANSITION_DURATION,
      startCamPos: solarScene.camera.position.clone(),
      startTarget: controls.target.clone(),
      endOffset: null,
      endCamPos: overviewCamPosVec.clone(),
      endTarget: overviewTargetVec.clone(),
    };

    relaxTransitionDistanceLimits();
    closeInfoCard();
    syncNavSelection();
    syncOrbitHighlight();
  }

  // ============================================================================
  // Public Control API: Pause, Speed, Orbits, Labels
  // ============================================================================

  function setPaused(paused) {
    const nextPaused = Boolean(paused);
    simState.paused = nextPaused;

    btnPlayPauseIconEl.innerHTML = nextPaused ? HUD_ICONS.play : HUD_ICONS.pause;
    btnPlayPauseLabelEl.textContent = nextPaused ? '播放' : '暂停';
    btnPlayPauseEl.setAttribute('aria-pressed', nextPaused ? 'true' : 'false');
    btnPlayPauseEl.classList.toggle('is-paused', nextPaused);

    syncStatusBadge();
  }

  function setSpeed(val) {
    const numeric = Number(val);
    if (!Number.isFinite(numeric)) return;

    const clamped = Math.min(
      SIMULATION_CONFIG.maxSpeed,
      Math.max(SIMULATION_CONFIG.minSpeed, numeric)
    );
    let rounded = Math.round(clamped * 10) / 10;
    if (Object.is(rounded, -0) || rounded === 0) {
      rounded = 0;
    }

    simState.speed = rounded;
    speedSliderEl.value = String(rounded);
    speedValueEl.textContent = `${rounded.toFixed(1)}x`;

    for (let i = 0; i < speedChipEls.length; i++) {
      const chip = speedChipEls[i];
      const chipSpeed = Number(chip.dataset.speed);
      chip.classList.toggle('is-active', Math.abs(simState.speed - chipSpeed) < 0.05);
    }

    const isReverse = simState.speed < 0;
    btnReverseEl.classList.toggle('is-reverse-active', isReverse);
    btnReverseEl.setAttribute('aria-pressed', isReverse ? 'true' : 'false');
    if (speedSliderWrapEl) {
      speedSliderWrapEl.classList.toggle('is-reverse', isReverse);
    }
    speedSliderEl.classList.toggle('is-reverse', isReverse);
    speedValueEl.classList.toggle('is-reverse', isReverse);

    syncStatusBadge();
  }

  function setOrbitsVisible(visible) {
    const show = Boolean(visible);
    simState.orbitsVisible = show;
    solarScene.setOrbitsVisible(show);

    btnToggleOrbitsEl.classList.toggle('is-active', show);
    btnToggleOrbitsEl.setAttribute('aria-pressed', show ? 'true' : 'false');
  }

  function setLabelsVisible(visible) {
    const show = Boolean(visible);
    simState.labelsVisible = show;

    btnToggleLabelsEl.classList.toggle('is-active', show);
    btnToggleLabelsEl.setAttribute('aria-pressed', show ? 'true' : 'false');

    if (labelsContainer) {
      labelsContainer.classList.toggle('is-hidden', !show);
      labelsContainer.setAttribute('aria-hidden', show ? 'false' : 'true');
    }

    if (show) {
      updateLabels();
    }
  }

  // ============================================================================
  // Floating 3D-to-2D Labels Projection
  // ============================================================================

  function updateLabels() {
    if (!labelsContainer) return;

    if (!simState.labelsVisible) {
      labelsContainer.classList.add('is-hidden');
      return;
    }

    labelsContainer.classList.remove('is-hidden');

    const width = canvas.clientWidth || window.innerWidth || 1;
    const height = canvas.clientHeight || window.innerHeight || 1;
    const camera = solarScene.camera;
    camera.updateMatrixWorld();

    for (let i = 0; i < CELESTIAL_BODIES.length; i++) {
      const body = CELESTIAL_BODIES[i];
      const el = labelElById.get(body.id);
      if (!el) continue;

      solarScene.getBodyWorldPosition(body.id, tmpWorldPos);

      if (body.id === 'moon') {
        const cameraDistToMoon = camera.position.distanceTo(tmpWorldPos);
        const showMoonLabel =
          focusedId === 'earth' || focusedId === 'moon' || cameraDistToMoon < 70;
        if (!showMoonLabel) {
          el.classList.add('is-offscreen');
          el.classList.remove('is-focused');
          continue;
        }
      }

      const verticalLift = body.radius * 1.32 + (body.id === 'sun' ? 2.2 : 0.45);
      tmpProjVec.set(tmpWorldPos.x, tmpWorldPos.y + verticalLift, tmpWorldPos.z);
      tmpProjVec.project(camera);

      const x = (tmpProjVec.x * 0.5 + 0.5) * width;
      const y = (-tmpProjVec.y * 0.5 + 0.5) * height;

      const isOffscreen =
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        tmpProjVec.z < -1 ||
        tmpProjVec.z > 1 ||
        x < -40 ||
        x > width + 40 ||
        y < -30 ||
        y > height + 30;

      if (isOffscreen) {
        el.classList.add('is-offscreen');
      } else {
        el.classList.remove('is-offscreen');
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }

      el.classList.toggle('is-focused', body.id === focusedId);
    }
  }

  // ============================================================================
  // Per-Frame Update Loop (Transitions, Continuous Orbital Tracking, Date, Labels)
  // ============================================================================

  function update(dt) {
    const clampedDt = Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 0.1);

    if (transition) {
      transition.elapsed += clampedDt;
      const rawT =
        transition.duration > 0 ? Math.min(1, transition.elapsed / transition.duration) : 1;
      const eased = 1 - Math.pow(1 - rawT, 3);

      if (transition.mode === 'focus') {
        solarScene.getBodyWorldPosition(transition.bodyId, tmpWorldPos);
        transition.endTarget.copy(tmpWorldPos);
        transition.endCamPos.copy(tmpWorldPos).add(transition.endOffset);

        controls.target.lerpVectors(transition.startTarget, transition.endTarget, eased);
        solarScene.camera.position.lerpVectors(transition.startCamPos, transition.endCamPos, eased);

        prevFocusWorldPos.copy(tmpWorldPos);
        hasPrevFocusPos = true;

        if (rawT >= 1) {
          controls.target.copy(transition.endTarget);
          solarScene.camera.position.copy(transition.endCamPos);
          applyFocusDistanceLimits(getBodyById(transition.bodyId), false);
          transition = null;
        }
        solarScene.camera.lookAt(controls.target);
      } else {
        controls.target.lerpVectors(transition.startTarget, transition.endTarget, eased);
        solarScene.camera.position.lerpVectors(transition.startCamPos, transition.endCamPos, eased);

        if (rawT >= 1) {
          controls.target.copy(transition.endTarget);
          solarScene.camera.position.copy(transition.endCamPos);
          applyOverviewDistanceLimits(false);
          transition = null;
        }
        solarScene.camera.lookAt(controls.target);
      }
    } else if (focusedId) {
      solarScene.getBodyWorldPosition(focusedId, tmpWorldPos);
      if (hasPrevFocusPos) {
        tmpDelta.subVectors(tmpWorldPos, prevFocusWorldPos);
        solarScene.camera.position.add(tmpDelta);
        controls.target.add(tmpDelta);
      }
      prevFocusWorldPos.copy(tmpWorldPos);
      hasPrevFocusPos = true;
    }

    if (!transition) {
      controls.update();
    }

    syncDateDisplay();
    updateLabels();
  }

  // ============================================================================
  // Raycaster 3D Picking & Hover Highlight on Canvas
  // ============================================================================

  function pickBodyAtClientPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }

    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointerNdc, solarScene.camera);
    const hits = raycaster.intersectObjects(solarScene.pickableMeshes, false);

    let closestAny = null;
    let closestSurface = null;

    for (let i = 0; i < hits.length; i++) {
      const hit = hits[i];
      const obj = hit.object;
      const bodyId = obj && obj.userData ? obj.userData.bodyId : null;
      if (!bodyId) continue;

      if (!closestAny) {
        closestAny = hit;
      }

      const isHitProxy = typeof obj.name === 'string' && obj.name.startsWith('hit_');
      if (!isHitProxy && !closestSurface) {
        closestSurface = hit;
        break;
      }
    }

    if (!closestAny) return null;

    // 当射线擦过相邻天体的隐形扩大拾取球，却精准命中另一颗天体的可见表面时，优先选择真实可见表面
    if (closestSurface && closestSurface.distance <= closestAny.distance + 10) {
      return closestSurface.object.userData.bodyId;
    }

    return closestAny.object.userData.bodyId;
  }

  canvas.style.cursor = 'grab';

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    isPointerDown = true;
    activePointerId = e.pointerId ?? 0;
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
    canvas.style.cursor = 'grabbing';
  });

  canvas.addEventListener('pointermove', (e) => {
    if (isPointerDown) {
      const moved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (moved >= HUD_CLICK_DRAG_THRESHOLD) {
        canvas.style.cursor = 'grabbing';
      }
      return;
    }

    const pickedId = pickBodyAtClientPoint(e.clientX, e.clientY);
    if (pickedId !== hoveredId) {
      hoveredId = pickedId;
      syncOrbitHighlight();
    }
    canvas.style.cursor = hoveredId ? 'pointer' : 'grab';
  });

  canvas.addEventListener('pointerup', (e) => {
    const pid = e.pointerId ?? 0;
    if (!isPointerDown || pid !== activePointerId) return;

    isPointerDown = false;
    activePointerId = null;

    const dragDist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    if (dragDist < HUD_CLICK_DRAG_THRESHOLD) {
      const pickedId = pickBodyAtClientPoint(e.clientX, e.clientY);
      if (pickedId) {
        focusBody(pickedId);
      }
    }

    const hoverAfter = pickBodyAtClientPoint(e.clientX, e.clientY);
    if (hoverAfter !== hoveredId) {
      hoveredId = hoverAfter;
      syncOrbitHighlight();
    }
    canvas.style.cursor = hoveredId ? 'pointer' : 'grab';
  });

  canvas.addEventListener('pointercancel', () => {
    isPointerDown = false;
    activePointerId = null;
    canvas.style.cursor = hoveredId ? 'pointer' : 'grab';
  });

  canvas.addEventListener('pointerleave', () => {
    if (!isPointerDown && hoveredId !== null) {
      hoveredId = null;
      syncOrbitHighlight();
    }
    if (!isPointerDown) {
      canvas.style.cursor = 'grab';
    }
  });

  // ============================================================================
  // DOM Event Wiring & Keyboard Shortcuts
  // ============================================================================

  for (const [bodyId, btn] of navBtnById.entries()) {
    btn.addEventListener('click', () => {
      focusBody(bodyId);
    });
    btn.addEventListener('pointerenter', () => {
      uiHoveredId = bodyId;
      syncOrbitHighlight();
    });
    btn.addEventListener('pointerleave', () => {
      if (uiHoveredId === bodyId) {
        uiHoveredId = null;
        syncOrbitHighlight();
      }
    });
  }

  btnCardCloseEl.addEventListener('click', () => {
    returnToOverview();
  });

  btnReturnOverviewEl.addEventListener('click', () => {
    returnToOverview();
  });

  btnRelatedBodyEl.addEventListener('click', () => {
    const targetId = btnRelatedBodyEl.dataset.targetId;
    if (targetId) {
      focusBody(targetId);
    }
  });

  btnPlayPauseEl.addEventListener('click', () => {
    setPaused(!simState.paused);
  });

  btnReverseEl.addEventListener('click', () => {
    const nextSpeed = simState.speed === 0 ? -1 : -simState.speed;
    setSpeed(nextSpeed);
  });

  speedSliderEl.addEventListener('input', () => {
    setSpeed(parseFloat(speedSliderEl.value));
  });

  speedSliderEl.addEventListener('change', () => {
    setSpeed(parseFloat(speedSliderEl.value));
  });

  for (let i = 0; i < speedChipEls.length; i++) {
    const chip = speedChipEls[i];
    chip.addEventListener('click', () => {
      setSpeed(Number(chip.dataset.speed));
    });
  }

  btnToggleOrbitsEl.addEventListener('click', () => {
    setOrbitsVisible(!simState.orbitsVisible);
  });

  btnToggleLabelsEl.addEventListener('click', () => {
    setLabelsVisible(!simState.labelsVisible);
  });

  btnDockOverviewEl.addEventListener('click', () => {
    returnToOverview();
  });

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const target = e.target;
    const tagName = target && target.tagName ? target.tagName.toUpperCase() : '';
    const isInput =
      tagName === 'INPUT' ||
      tagName === 'TEXTAREA' ||
      tagName === 'SELECT' ||
      Boolean(target && target.isContentEditable);

    if (e.key === 'Escape') {
      if (isInput && typeof target.blur === 'function') {
        target.blur();
      }
      returnToOverview();
      return;
    }

    if (isInput) return;

    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      setPaused(!simState.paused);
    }
  });

  // ============================================================================
  // Initial State Synchronization
  // ============================================================================

  setPaused(simState.paused);
  setSpeed(simState.speed);
  setOrbitsVisible(simState.orbitsVisible);
  setLabelsVisible(simState.labelsVisible);
  syncNavSelection();
  syncDateDisplay();
  updateLabels();

  return {
    focusBody,
    returnToOverview,
    setPaused,
    setSpeed,
    setOrbitsVisible,
    setLabelsVisible,
    update,
    getState: () => ({
      focusedId,
      hoveredId,
      isTransitioning: Boolean(transition),
    }),
  };
}
