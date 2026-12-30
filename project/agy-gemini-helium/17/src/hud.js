/**
 * 深空科幻毛玻璃 HUD、3D 投影悬浮标签、导航栏、播放控制、快捷键与天文百科卡片模块
 * 注意：构建脚本会剥离 export 并将模块内联至单文件，因此不引入外部依赖，
 * 所有顶层内部标识符均使用 hud / HUD_ 前缀，仅通过 createHUD(THREE, options) 暴露接口。
 */

const HUD_HINT_AUTO_HIDE_MS = 8000;
const HUD_LABEL_MARGIN_PX = 40;
const HUD_TOOLTIP_MARGIN_PX = 12;
const HUD_TOOLTIP_OFFSET_X = 14;
const HUD_SPEED_PRESET_EPSILON = 0.05;
const HUD_MIN_LABEL_OPACITY = 0.66;

function hudClamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function hudNormalizeSpeed(speed) {
  const num = Number(speed);
  if (!Number.isFinite(num) || Math.abs(num) < 0.001) {
    return 0;
  }
  return num;
}

function hudFormatSpeed(speed) {
  const normalized = hudNormalizeSpeed(speed);
  return `${normalized.toFixed(1)}x`;
}

function hudFormatDate(simDate) {
  if (simDate instanceof Date && !Number.isNaN(simDate.getTime())) {
    const year = String(simDate.getFullYear()).padStart(4, '0');
    const month = String(simDate.getMonth() + 1).padStart(2, '0');
    const day = String(simDate.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  if (typeof simDate === 'string' && simDate.trim()) {
    return simDate.trim();
  }
  return null;
}

function hudIsEditableTarget(target) {
  if (!target || typeof target !== 'object') {
    return false;
  }
  if (target.isContentEditable) {
    return true;
  }
  const tagName = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
  if (tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  if (tagName === 'INPUT') {
    const inputType = typeof target.type === 'string' ? target.type.toLowerCase() : 'text';
    return inputType !== 'range' && inputType !== 'button' && inputType !== 'checkbox';
  }
  return false;
}

function hudIsRangeInput(target) {
  if (!target || typeof target !== 'object') {
    return false;
  }
  const tagName = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
  const inputType = typeof target.type === 'string' ? target.type.toLowerCase() : '';
  return tagName === 'INPUT' && inputType === 'range';
}

function hudListen(cleanupFns, element, eventName, handler, options) {
  if (!element || typeof element.addEventListener !== 'function') {
    return;
  }
  element.addEventListener(eventName, handler, options);
  cleanupFns.push(() => {
    element.removeEventListener(eventName, handler, options);
  });
}

function hudSafeSetText(element, value, fallback = '—') {
  if (!element) {
    return;
  }
  element.textContent = value !== undefined && value !== null && value !== '' ? String(value) : fallback;
}

export function createHUD(THREE, options = {}) {
  const {
    bodies = [],
    config = {},
    onSelectBody = () => {},
    onReturnOverview = () => {},
    onTogglePlay = () => {},
    onSpeedChange = () => {},
    onToggleOrbits = () => {},
    onToggleLabels = () => {},
  } = options;

  const bodyList = Array.isArray(bodies) ? bodies : [];
  const bodyIndexMap = new Map();
  bodyList.forEach((body, index) => {
    if (body && body.id) {
      bodyIndexMap.set(body.id, index);
    }
  });

  const minSpeed = Number.isFinite(config.minTimeSpeed) ? config.minTimeSpeed : -10;
  const maxSpeed = Number.isFinite(config.maxTimeSpeed) ? config.maxTimeSpeed : 10;

  // 获取 DOM 元素引用
  const dom = {
    labelsLayer: document.getElementById('labels-layer'),
    hoverTooltip: document.getElementById('hover-tooltip'),
    simDate: document.getElementById('sim-date'),
    statusBadge: document.getElementById('status-badge'),
    statusText: document.getElementById('status-text'),
    topReturnBtn: document.getElementById('top-return-btn'),
    interactionHint: document.getElementById('interaction-hint'),
    encyclopediaCard: document.getElementById('encyclopedia-card'),
    cardCategory: document.getElementById('card-category'),
    cardNameZh: document.getElementById('card-name-zh'),
    cardNameEn: document.getElementById('card-name-en'),
    cardCloseBtn: document.getElementById('card-close-btn'),
    cardSummary: document.getElementById('card-summary'),
    cardScrollBody: document.querySelector('#encyclopedia-card .card-scroll-body'),
    statDiameter: document.getElementById('stat-diameter'),
    statDistance: document.getElementById('stat-distance'),
    statOrbit: document.getElementById('stat-orbit'),
    statRotation: document.getElementById('stat-rotation'),
    statTemperature: document.getElementById('stat-temperature'),
    statMoons: document.getElementById('stat-moons'),
    cardFunFacts: document.getElementById('card-fun-facts'),
    cardPrevBtn: document.getElementById('card-prev-btn'),
    cardReturnBtn: document.getElementById('card-return-btn'),
    cardNextBtn: document.getElementById('card-next-btn'),
    planetNav: document.getElementById('planet-nav'),
    btnPlayPause: document.getElementById('btn-play-pause'),
    playPauseIcon: document.getElementById('play-pause-icon'),
    playPauseLabel: document.getElementById('play-pause-label'),
    speedSlider: document.getElementById('speed-slider'),
    speedValue: document.getElementById('speed-value'),
    presetBtns: Array.from(document.querySelectorAll('.preset-btn')),
    btnToggleOrbits: document.getElementById('btn-toggle-orbits'),
    btnToggleLabels: document.getElementById('btn-toggle-labels'),
    btnResetView: document.getElementById('btn-reset-view'),
    loadingOverlay: document.getElementById('loading-overlay'),
    loadingStatus: document.getElementById('loading-status'),
  };

  if (dom.speedSlider) {
    dom.speedSlider.min = String(minSpeed);
    dom.speedSlider.max = String(maxSpeed);
  }

  const cleanupFns = [];
  const navButtons = new Map();
  const labelEntries = [];
  const projectedVec = THREE && typeof THREE.Vector3 === 'function' ? new THREE.Vector3() : null;

  let activeBodyId = null;
  let orbitsVisible = true;
  let labelsVisible = true;
  let lastHoverBodyId = null;
  let hintHidden = false;
  let disposed = false;

  // 交互提示自动隐藏
  let hintTimerId = null;

  function hideHint() {
    if (hintHidden) {
      return;
    }
    hintHidden = true;
    if (hintTimerId !== null) {
      window.clearTimeout(hintTimerId);
      hintTimerId = null;
    }
    if (dom.interactionHint) {
      dom.interactionHint.classList.add('is-hidden');
    }
  }

  if (dom.interactionHint) {
    hintTimerId = window.setTimeout(() => {
      hintTimerId = null;
      hideHint();
    }, HUD_HINT_AUTO_HIDE_MS);
  }

  function triggerSelectBody(bodyId) {
    if (disposed || !bodyId) {
      return;
    }
    hideHint();
    onSelectBody(bodyId);
  }

  function triggerReturnOverview() {
    if (disposed) {
      return;
    }
    hideHint();
    onReturnOverview();
  }

  function cycleBody(delta) {
    if (disposed || bodyList.length === 0) {
      return;
    }
    const currentIndex = activeBodyId !== null && bodyIndexMap.has(activeBodyId)
      ? bodyIndexMap.get(activeBodyId)
      : -1;
    let nextIndex;
    if (currentIndex === -1) {
      nextIndex = delta < 0 ? bodyList.length - 1 : 0;
    } else {
      nextIndex = (currentIndex + delta + bodyList.length) % bodyList.length;
    }
    const nextBody = bodyList[nextIndex];
    if (nextBody && nextBody.id) {
      triggerSelectBody(nextBody.id);
    }
  }

  // 构建底部行星导航栏
  if (dom.planetNav) {
    const navFragment = document.createDocumentFragment();
    bodyList.forEach((body) => {
      if (!body || !body.id) {
        return;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-planet-btn';
      btn.dataset.bodyId = body.id;
      btn.title = `${body.nameZh} (${body.nameEn || body.id})`;
      btn.style.setProperty('--dot-color', body.color || '#38bdf8');

      const dot = document.createElement('span');
      dot.className = 'nav-planet-dot';
      dot.setAttribute('aria-hidden', 'true');

      const nameSpan = document.createElement('span');
      nameSpan.textContent = body.nameZh || body.id;

      btn.appendChild(dot);
      btn.appendChild(nameSpan);

      hudListen(cleanupFns, btn, 'click', () => {
        triggerSelectBody(body.id);
      });

      navButtons.set(body.id, btn);
      navFragment.appendChild(btn);
    });
    dom.planetNav.textContent = '';
    dom.planetNav.appendChild(navFragment);
  }

  // 构建 3D 投影悬浮名称标签
  if (dom.labelsLayer) {
    const labelFragment = document.createDocumentFragment();
    bodyList.forEach((body) => {
      if (!body || !body.id) {
        return;
      }
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'planet-label';
      el.dataset.bodyId = body.id;
      el.style.setProperty('--dot-color', body.color || '#38bdf8');
      el.style.display = 'none';

      const zhSpan = document.createElement('span');
      zhSpan.textContent = body.nameZh || body.id;
      el.appendChild(zhSpan);

      if (body.nameEn) {
        const enSpan = document.createElement('span');
        enSpan.className = 'label-en';
        enSpan.textContent = body.nameEn;
        el.appendChild(enSpan);
      }

      hudListen(cleanupFns, el, 'click', (event) => {
        event.stopPropagation();
        triggerSelectBody(body.id);
      });

      labelEntries.push({
        body,
        el,
        visible: false,
        lastTransform: '',
        lastOpacity: '',
        lastZIndex: '',
      });
      labelFragment.appendChild(el);
    });
    dom.labelsLayer.textContent = '';
    dom.labelsLayer.appendChild(labelFragment);
  }

  function setActiveBody(bodyId) {
    activeBodyId = bodyId || null;

    navButtons.forEach((btn, id) => {
      const isActive = id === activeBodyId;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-current', isActive ? 'true' : 'false');
      if (isActive && typeof btn.scrollIntoView === 'function') {
        try {
          btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        } catch {
          btn.scrollIntoView();
        }
      }
    });

    for (let i = 0; i < labelEntries.length; i += 1) {
      const entry = labelEntries[i];
      entry.el.classList.toggle('is-active', entry.body.id === activeBodyId);
    }
  }

  function updateLabels(camera, width, height, getLabelWorldPositionFn) {
    if (
      disposed ||
      !labelsVisible ||
      !dom.labelsLayer ||
      !projectedVec ||
      !camera ||
      !width ||
      !height ||
      typeof getLabelWorldPositionFn !== 'function'
    ) {
      return;
    }

    const camPos = camera.position;

    for (let i = 0; i < labelEntries.length; i += 1) {
      const entry = labelEntries[i];
      const worldPos = getLabelWorldPositionFn(entry.body, projectedVec);

      if (!worldPos) {
        if (entry.visible) {
          entry.el.style.display = 'none';
          entry.visible = false;
        }
        continue;
      }

      if (worldPos !== projectedVec) {
        projectedVec.copy(worldPos);
      }

      const distance = camPos ? projectedVec.distanceTo(camPos) : 0;
      projectedVec.project(camera);

      const isBehindOrClipped =
        !Number.isFinite(projectedVec.x) ||
        !Number.isFinite(projectedVec.y) ||
        !Number.isFinite(projectedVec.z) ||
        projectedVec.z > 1 ||
        projectedVec.z < -1;

      if (isBehindOrClipped) {
        if (entry.visible) {
          entry.el.style.display = 'none';
          entry.visible = false;
        }
        continue;
      }

      const sx = (projectedVec.x * 0.5 + 0.5) * width;
      const sy = (-projectedVec.y * 0.5 + 0.5) * height;

      const isOutside =
        sx < -HUD_LABEL_MARGIN_PX ||
        sx > width + HUD_LABEL_MARGIN_PX ||
        sy < -HUD_LABEL_MARGIN_PX ||
        sy > height + HUD_LABEL_MARGIN_PX;

      if (isOutside) {
        if (entry.visible) {
          entry.el.style.display = 'none';
          entry.visible = false;
        }
        continue;
      }

      if (!entry.visible) {
        entry.el.style.display = 'inline-flex';
        entry.visible = true;
      }

      const rx = sx.toFixed(1);
      const ry = sy.toFixed(1);
      const transform = `translate(${rx}px, ${ry}px) translate(-50%, -100%)`;
      if (transform !== entry.lastTransform) {
        entry.el.style.transform = transform;
        entry.lastTransform = transform;
      }

      const isActive = entry.body.id === activeBodyId;
      let opacity = '';
      if (!isActive && distance > 110) {
        const fadeFactor = hudClamp(1 - (distance - 110) / 260, HUD_MIN_LABEL_OPACITY, 1);
        opacity = fadeFactor.toFixed(2);
      }
      if (opacity !== entry.lastOpacity) {
        entry.el.style.opacity = opacity;
        entry.lastOpacity = opacity;
      }

      const zIndex = isActive ? '250' : String(Math.round(hudClamp((1 - projectedVec.z) * 100, 1, 200)));
      if (zIndex !== entry.lastZIndex) {
        entry.el.style.zIndex = zIndex;
        entry.lastZIndex = zIndex;
      }
    }
  }

  function showBodyCard(body) {
    if (disposed || !body || !dom.encyclopediaCard) {
      return;
    }

    const accent = body.accentColor || body.color || '#38bdf8';
    dom.encyclopediaCard.style.setProperty('--card-accent', accent);

    hudSafeSetText(dom.cardCategory, body.category, '天体');
    hudSafeSetText(dom.cardNameZh, body.nameZh, body.id);
    hudSafeSetText(dom.cardNameEn, body.nameEn, '');
    hudSafeSetText(dom.cardSummary, body.summary, '');

    const facts = body.facts || {};
    hudSafeSetText(dom.statDiameter, facts.diameter);
    hudSafeSetText(dom.statDistance, facts.distanceFromSun);
    hudSafeSetText(dom.statOrbit, facts.orbitalPeriod);
    hudSafeSetText(dom.statRotation, facts.rotationPeriod);
    hudSafeSetText(dom.statTemperature, facts.temperature);
    hudSafeSetText(dom.statMoons, facts.moons);

    if (dom.cardFunFacts) {
      const funFragment = document.createDocumentFragment();
      const funList = Array.isArray(body.funFacts) ? body.funFacts : [];
      funList.forEach((factText) => {
        const li = document.createElement('li');
        li.textContent = String(factText);
        funFragment.appendChild(li);
      });
      dom.cardFunFacts.textContent = '';
      dom.cardFunFacts.appendChild(funFragment);
    }

    if (dom.cardScrollBody) {
      dom.cardScrollBody.scrollTop = 0;
    }

    dom.encyclopediaCard.classList.add('is-open');
    dom.encyclopediaCard.setAttribute('aria-hidden', 'false');

    if (dom.topReturnBtn) {
      dom.topReturnBtn.classList.add('is-visible');
    }

    setActiveBody(body.id);
  }

  function hideBodyCard() {
    if (dom.encyclopediaCard) {
      dom.encyclopediaCard.classList.remove('is-open');
      dom.encyclopediaCard.setAttribute('aria-hidden', 'true');
    }
    if (dom.topReturnBtn) {
      dom.topReturnBtn.classList.remove('is-visible');
    }
    setActiveBody(null);
  }

  function syncPlaybackState(state = {}) {
    const hasPaused = typeof state.isPaused === 'boolean';
    const isPaused = hasPaused ? state.isPaused : false;
    const hasSpeed = state.timeSpeed !== undefined && state.timeSpeed !== null;
    const rawSpeed = hasSpeed ? hudClamp(hudNormalizeSpeed(state.timeSpeed), minSpeed, maxSpeed) : 1;
    const isReverse = rawSpeed < 0;
    const formattedSpeed = hudFormatSpeed(rawSpeed);

    if (hasPaused && dom.btnPlayPause) {
      dom.btnPlayPause.classList.toggle('is-paused', isPaused);
      dom.btnPlayPause.setAttribute('aria-pressed', isPaused ? 'true' : 'false');
    }
    if (hasPaused && dom.playPauseIcon) {
      dom.playPauseIcon.textContent = isPaused ? '▶' : '⏸';
    }
    if (hasPaused && dom.playPauseLabel) {
      dom.playPauseLabel.textContent = isPaused ? '播放' : '暂停';
    }

    if (hasSpeed && dom.speedSlider) {
      const currentSliderVal = Number.parseFloat(dom.speedSlider.value);
      if (!Number.isFinite(currentSliderVal) || Math.abs(currentSliderVal - rawSpeed) > 0.001) {
        dom.speedSlider.value = String(rawSpeed);
      }
      dom.speedSlider.classList.toggle('is-reverse', isReverse);
    }

    if (hasSpeed && dom.speedValue) {
      dom.speedValue.textContent = formattedSpeed;
      dom.speedValue.classList.toggle('is-reverse', isReverse);
    }

    if (hasSpeed) {
      for (let i = 0; i < dom.presetBtns.length; i += 1) {
        const btn = dom.presetBtns[i];
        const presetSpeed = Number.parseFloat(btn.dataset.speed);
        const isMatched =
          Number.isFinite(presetSpeed) && Math.abs(presetSpeed - rawSpeed) < HUD_SPEED_PRESET_EPSILON;
        btn.classList.toggle('is-active', isMatched);
        btn.setAttribute('aria-pressed', isMatched ? 'true' : 'false');
      }
    }

    if (dom.statusBadge && (hasPaused || hasSpeed)) {
      dom.statusBadge.classList.toggle('is-paused', isPaused);
      dom.statusBadge.classList.toggle('is-reverse', !isPaused && isReverse);
    }

    if (dom.statusText && (hasPaused || hasSpeed)) {
      if (isPaused) {
        dom.statusText.textContent = '已暂停';
      } else if (isReverse) {
        dom.statusText.textContent = `${formattedSpeed} 倒流`;
      } else {
        dom.statusText.textContent = formattedSpeed;
      }
    }

    if (state.simDate !== undefined && state.simDate !== null && dom.simDate) {
      const formattedDate = hudFormatDate(state.simDate);
      if (formattedDate !== null) {
        dom.simDate.textContent = formattedDate;
      }
    }
  }

  function syncDisplayToggles(state = {}) {
    if (typeof state.orbitsVisible === 'boolean') {
      orbitsVisible = state.orbitsVisible;
    }
    if (typeof state.labelsVisible === 'boolean') {
      labelsVisible = state.labelsVisible;
    }

    if (dom.btnToggleOrbits) {
      dom.btnToggleOrbits.classList.toggle('is-active', orbitsVisible);
      dom.btnToggleOrbits.setAttribute('aria-pressed', orbitsVisible ? 'true' : 'false');
    }

    if (dom.btnToggleLabels) {
      dom.btnToggleLabels.classList.toggle('is-active', labelsVisible);
      dom.btnToggleLabels.setAttribute('aria-pressed', labelsVisible ? 'true' : 'false');
    }

    if (dom.labelsLayer) {
      dom.labelsLayer.classList.toggle('is-hidden', !labelsVisible);
    }
  }

  function setHoverBody(body, clientX, clientY) {
    const tooltip = dom.hoverTooltip;
    if (!tooltip) {
      return;
    }
    if (disposed || !body || !body.id) {
      lastHoverBodyId = null;
      tooltip.classList.remove('is-visible');
      return;
    }

    if (body.id !== lastHoverBodyId) {
      lastHoverBodyId = body.id;
      tooltip.textContent = '';

      const zhText = document.createTextNode(body.nameZh || body.id);
      tooltip.appendChild(zhText);

      const sub = document.createElement('span');
      sub.className = 'tip-sub';
      sub.textContent = body.nameEn ? `${body.nameEn} · 点击聚焦` : '点击聚焦';
      tooltip.appendChild(sub);
    }

    tooltip.classList.add('is-visible');

    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    const vh = window.innerHeight || document.documentElement.clientHeight || 720;
    const tipWidth = tooltip.offsetWidth || 136;
    const tipHeight = tooltip.offsetHeight || 30;
    const halfH = tipHeight * 0.5;

    let left = Number.isFinite(clientX) ? clientX : vw * 0.5;
    if (left + HUD_TOOLTIP_OFFSET_X + tipWidth > vw - HUD_TOOLTIP_MARGIN_PX) {
      // 右侧空间不足时翻转到指针左侧
      left = Math.max(
        HUD_TOOLTIP_MARGIN_PX - HUD_TOOLTIP_OFFSET_X,
        left - tipWidth - HUD_TOOLTIP_OFFSET_X * 2
      );
    }
    left = hudClamp(
      left,
      HUD_TOOLTIP_MARGIN_PX - HUD_TOOLTIP_OFFSET_X,
      Math.max(HUD_TOOLTIP_MARGIN_PX - HUD_TOOLTIP_OFFSET_X, vw - tipWidth - HUD_TOOLTIP_OFFSET_X - HUD_TOOLTIP_MARGIN_PX)
    );

    const top = hudClamp(
      Number.isFinite(clientY) ? clientY : vh * 0.5,
      halfH + HUD_TOOLTIP_MARGIN_PX,
      Math.max(halfH + HUD_TOOLTIP_MARGIN_PX, vh - halfH - HUD_TOOLTIP_MARGIN_PX)
    );

    tooltip.style.left = `${Math.round(left)}px`;
    tooltip.style.top = `${Math.round(top)}px`;
  }

  function setLoadingStatus(message, isError = false) {
    if (dom.loadingStatus && message !== undefined && message !== null) {
      dom.loadingStatus.textContent = String(message);
    }
    if (dom.loadingOverlay) {
      dom.loadingOverlay.classList.toggle('is-error', Boolean(isError));
      if (isError) {
        dom.loadingOverlay.classList.remove('is-hidden');
      }
    }
  }

  function hideLoadingOverlay() {
    if (dom.loadingOverlay) {
      dom.loadingOverlay.classList.add('is-hidden');
    }
  }

  // 绑定百科卡片与返回按钮事件
  hudListen(cleanupFns, dom.cardPrevBtn, 'click', () => cycleBody(-1));
  hudListen(cleanupFns, dom.cardNextBtn, 'click', () => cycleBody(1));
  hudListen(cleanupFns, dom.cardCloseBtn, 'click', triggerReturnOverview);
  hudListen(cleanupFns, dom.cardReturnBtn, 'click', triggerReturnOverview);
  hudListen(cleanupFns, dom.topReturnBtn, 'click', triggerReturnOverview);
  hudListen(cleanupFns, dom.btnResetView, 'click', triggerReturnOverview);

  // 绑定播放控制事件
  hudListen(cleanupFns, dom.btnPlayPause, 'click', () => {
    hideHint();
    onTogglePlay();
  });

  hudListen(cleanupFns, dom.speedSlider, 'input', () => {
    hideHint();
    const val = hudClamp(hudNormalizeSpeed(dom.speedSlider.value), minSpeed, maxSpeed);
    onSpeedChange(val);
  });

  dom.presetBtns.forEach((btn) => {
    hudListen(cleanupFns, btn, 'click', () => {
      const presetSpeed = Number.parseFloat(btn.dataset.speed);
      if (Number.isFinite(presetSpeed)) {
        hideHint();
        onSpeedChange(hudClamp(hudNormalizeSpeed(presetSpeed), minSpeed, maxSpeed));
      }
    });
  });

  // 绑定显示开关事件
  function handleToggleOrbits() {
    hideHint();
    const next = !orbitsVisible;
    syncDisplayToggles({ orbitsVisible: next });
    onToggleOrbits(next);
  }

  function handleToggleLabels() {
    hideHint();
    const next = !labelsVisible;
    syncDisplayToggles({ labelsVisible: next });
    onToggleLabels(next);
  }

  hudListen(cleanupFns, dom.btnToggleOrbits, 'click', handleToggleOrbits);
  hudListen(cleanupFns, dom.btnToggleLabels, 'click', handleToggleLabels);

  // 全局键盘快捷键
  function handleKeyDown(event) {
    if (
      disposed ||
      !event ||
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      hudIsEditableTarget(event.target)
    ) {
      return;
    }

    const key = event.key || '';
    const lowerKey = key.toLowerCase();

    if (event.code === 'Space' || key === ' ') {
      event.preventDefault();
      hideHint();
      onTogglePlay();
      return;
    }

    if (key === 'Escape' || lowerKey === 'r') {
      event.preventDefault();
      triggerReturnOverview();
      return;
    }

    if (lowerKey === 'o') {
      event.preventDefault();
      handleToggleOrbits();
      return;
    }

    if (lowerKey === 'l') {
      event.preventDefault();
      handleToggleLabels();
      return;
    }

    if (key.length === 1 && key >= '0' && key <= '9' && !event.shiftKey) {
      const index = Number.parseInt(key, 10);
      if (index >= 0 && index < bodyList.length) {
        event.preventDefault();
        triggerSelectBody(bodyList[index].id);
      }
      return;
    }

    if ((key === 'ArrowLeft' || key === 'ArrowRight') && activeBodyId !== null && !hudIsRangeInput(event.target)) {
      event.preventDefault();
      cycleBody(key === 'ArrowLeft' ? -1 : 1);
    }
  }

  hudListen(cleanupFns, window, 'keydown', handleKeyDown);

  function dispose() {
    if (disposed) {
      return;
    }
    disposed = true;

    if (hintTimerId !== null) {
      window.clearTimeout(hintTimerId);
      hintTimerId = null;
    }

    for (let i = cleanupFns.length - 1; i >= 0; i -= 1) {
      cleanupFns[i]();
    }
    cleanupFns.length = 0;

    navButtons.clear();
    labelEntries.length = 0;
    lastHoverBodyId = null;

    if (dom.planetNav) {
      dom.planetNav.textContent = '';
    }
    if (dom.labelsLayer) {
      dom.labelsLayer.textContent = '';
    }
    if (dom.hoverTooltip) {
      dom.hoverTooltip.classList.remove('is-visible');
      dom.hoverTooltip.textContent = '';
    }
  }

  return {
    updateLabels,
    showBodyCard,
    hideBodyCard,
    setActiveBody,
    syncPlaybackState,
    syncDisplayToggles,
    setHoverBody,
    hideHint,
    setLoadingStatus,
    hideLoadingOverlay,
    dispose,
  };
}
