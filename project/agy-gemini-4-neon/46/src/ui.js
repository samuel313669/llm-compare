(function (global) {
  'use strict';

  var POWER_MIN = 2.0;
  var POWER_MAX = 12.0;
  var POWER_DEFAULT = 8.0;
  var POWER_MID = 7.0;
  var POWER_AMP = 5.0;
  var BASE_BREATH_RATE = 0.32; // rad/s -> ~19.6s per full 2.0 <-> 12.0 cycle at 1.0x
  var TWO_PI = Math.PI * 2;

  var POWER_PRESETS = [
    { value: 2.0, label: '2.0', title: '2.0 · 原始球瓣 (Quadratic Bloom)' },
    { value: 4.0, label: '4.0', title: '4.0 · 圣殿穹顶 (Temple Dome)' },
    { value: 8.0, label: '8.0', title: '8.0 · 经典珊瑚球 (Classic Bulb)' },
    { value: 12.0, label: '12.0', title: '12.0 · 尖塔星簇 (Spire Cluster)' }
  ];

  var BREATH_SPEEDS = [
    { value: 0.5, label: '0.5×' },
    { value: 1.0, label: '1.0×' },
    { value: 2.0, label: '2.0×' }
  ];

  var DETAIL_LEVELS = [
    { value: 0.75, label: '标准' },
    { value: 1.0, label: '精细' },
    { value: 1.35, label: '极致' }
  ];

  var DEFAULT_PALETTES = [
    {
      index: 0,
      label: '珊瑚圣殿',
      sublabel: 'Coral Temple',
      swatch: 'linear-gradient(135deg, #2b1815 0%, #c8634a 48%, #e8b878 82%, #f8edd9 100%)'
    },
    {
      index: 1,
      label: '黑曜鎏金',
      sublabel: 'Obsidian Gold',
      swatch: 'linear-gradient(135deg, #0b0d12 0%, #2c251d 42%, #c7923d 78%, #f8e2a3 100%)'
    },
    {
      index: 2,
      label: '深渊翡翠',
      sublabel: 'Abyssal Jade',
      swatch: 'linear-gradient(135deg, #07161c 0%, #0f525c 46%, #3cb59e 80%, #baf5e1 100%)'
    },
    {
      index: 3,
      label: '象牙遗迹',
      sublabel: 'Ivory Relic',
      swatch: 'linear-gradient(135deg, #1d1a16 0%, #726455 46%, #d0bfa6 78%, #f7f1e5 100%)'
    }
  ];

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function hasCJK(str) {
    return typeof str === 'string' && /[\u4e00-\u9fff]/.test(str);
  }

  function buildGradient(colors) {
    if (!Array.isArray(colors) || colors.length === 0) return null;
    if (colors.length === 1) return String(colors[0]);
    var stops = colors.map(function (c, idx) {
      var pct = Math.round((idx / (colors.length - 1)) * 100);
      return String(c) + ' ' + pct + '%';
    });
    return 'linear-gradient(135deg, ' + stops.join(', ') + ')';
  }

  function resolvePalettes(rawList) {
    if (!Array.isArray(rawList) || rawList.length === 0) {
      return DEFAULT_PALETTES.slice();
    }

    return rawList.map(function (entry, i) {
      var fb = DEFAULT_PALETTES[i] || {
        index: i,
        label: '材质 ' + (i + 1),
        sublabel: 'Palette ' + (i + 1),
        swatch: 'linear-gradient(135deg, #181c24 0%, #d69b5c 70%, #f4eee4 100%)'
      };

      if (typeof entry === 'string') {
        return {
          index: i,
          label: hasCJK(entry) ? entry : fb.label,
          sublabel: hasCJK(entry) ? fb.sublabel : entry,
          swatch: fb.swatch
        };
      }

      if (!entry || typeof entry !== 'object') {
        return {
          index: i,
          label: fb.label,
          sublabel: fb.sublabel,
          swatch: fb.swatch
        };
      }

      var rawName = typeof entry.name === 'string' ? entry.name : '';
      var label =
        entry.cnName ||
        entry.zhName ||
        entry.zh ||
        entry.label ||
        (hasCJK(rawName) ? rawName : fb.label);
      var sublabel =
        entry.enName ||
        entry.en ||
        entry.subtitle ||
        (!hasCJK(rawName) && rawName ? rawName : fb.sublabel);

      var swatch =
        (typeof entry.gradient === 'string' && entry.gradient) ||
        (typeof entry.swatch === 'string' && entry.swatch) ||
        buildGradient(entry.colors) ||
        buildGradient(entry.swatches) ||
        fb.swatch;

      return {
        index: i,
        label: String(label),
        sublabel: String(sublabel),
        swatch: swatch
      };
    });
  }

  function isTypingElement(target) {
    if (!target || typeof target !== 'object') return false;
    if (target.isContentEditable) return true;
    var tag = target.tagName ? String(target.tagName).toUpperCase() : '';
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      var type = (target.type || 'text').toLowerCase();
      return (
        type !== 'range' &&
        type !== 'button' &&
        type !== 'submit' &&
        type !== 'reset' &&
        type !== 'checkbox' &&
        type !== 'radio'
      );
    }
    return false;
  }

  function createSVG(paths, viewBox) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', viewBox || '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < paths.length; i++) {
      var spec = paths[i];
      var el = document.createElementNS(ns, spec.tag || 'path');
      for (var attr in spec) {
        if (attr !== 'tag' && Object.prototype.hasOwnProperty.call(spec, attr)) {
          el.setAttribute(attr, spec[attr]);
        }
      }
      svg.appendChild(el);
    }
    return svg;
  }

  function createUIController(container, callbacks) {
    var cb = callbacks || {};
    var host = container || document.body;
    var shaderPalettes =
      cb.palettes ||
      (global.MandelbulbShaders && global.MandelbulbShaders.PALETTES) ||
      null;
    var palettes = resolvePalettes(shaderPalettes);

    var state = {
      power: POWER_DEFAULT,
      breathing: false,
      breathSpeed: 1.0,
      palette: 0,
      autoOrbit: false,
      detail: 1.0,
      collapsed: false
    };

    var breathPhase = Math.asin(clamp((state.power - POWER_MID) / POWER_AMP, -1, 1));
    var lastTelemetry = { fps: '', dist: '', radius: '' };
    var cleanups = [];

    function on(el, type, handler, options) {
      if (!el) return;
      el.addEventListener(type, handler, options);
      cleanups.push(function () {
        el.removeEventListener(type, handler, options);
      });
    }

    function stopBubble(el) {
      var events = [
        'pointerdown',
        'mousedown',
        'touchstart',
        'touchmove',
        'wheel',
        'dblclick',
        'contextmenu'
      ];
      for (var i = 0; i < events.length; i++) {
        on(el, events[i], function (e) {
          e.stopPropagation();
        });
      }
    }

    // =========================================================================
    // Build HUD DOM Structure
    // =========================================================================
    var hudRoot = document.createElement('div');
    hudRoot.className = 'mb-hud-root';

    // 1. Top-Left Minimal Sculptural Title Badge
    var titleBadge = document.createElement('header');
    titleBadge.className = 'mb-title-badge';
    titleBadge.setAttribute('aria-label', '3D 曼德尔球分形雕塑');
    titleBadge.innerHTML =
      '<span class="mb-title-accent" aria-hidden="true"></span>' +
      '<div class="mb-title-text">' +
      '  <div class="mb-eyebrow">3D RAYMARCHING · FRACTAL SCULPTURE</div>' +
      '  <h1 class="mb-title">曼德尔球分形雕塑 <span class="mb-title-en">MANDELBULB</span></h1>' +
      '</div>';
    hudRoot.appendChild(titleBadge);

    // 2. Top-Right Collapsible Control Panel
    var panelEl = document.createElement('aside');
    panelEl.className = 'mb-panel';
    panelEl.id = 'control-panel';
    panelEl.setAttribute('aria-label', '分形雕塑控制面板');

    // Panel Header
    var headerEl = document.createElement('div');
    headerEl.className = 'mb-panel-header';

    var headingEl = document.createElement('div');
    headingEl.className = 'mb-panel-heading';

    var statusDot = document.createElement('span');
    statusDot.className = 'mb-status-dot';
    statusDot.setAttribute('aria-hidden', 'true');

    var panelTitle = document.createElement('span');
    panelTitle.className = 'mb-panel-title';
    panelTitle.textContent = '雕塑控制';

    var compactPowerEl = document.createElement('span');
    compactPowerEl.className = 'mb-compact-power';
    compactPowerEl.id = 'compact-power-readout';
    compactPowerEl.setAttribute('aria-hidden', 'true');
    compactPowerEl.textContent = 'P ' + state.power.toFixed(2);

    headingEl.appendChild(statusDot);
    headingEl.appendChild(panelTitle);
    headingEl.appendChild(compactPowerEl);

    var panelToggleBtn = document.createElement('button');
    panelToggleBtn.type = 'button';
    panelToggleBtn.id = 'panel-toggle-btn';
    panelToggleBtn.className = 'mb-icon-btn';
    panelToggleBtn.setAttribute('aria-expanded', 'true');
    panelToggleBtn.setAttribute('aria-controls', 'panel-body-region');
    panelToggleBtn.setAttribute('aria-label', '收起控制面板');
    panelToggleBtn.title = '收起面板 (H)';
    panelToggleBtn.appendChild(
      createSVG([{ tag: 'polyline', points: '18 15 12 9 6 15' }])
    );

    headerEl.appendChild(headingEl);
    headerEl.appendChild(panelToggleBtn);
    panelEl.appendChild(headerEl);

    // Collapsible Body Wrapper
    var collapseWrap = document.createElement('div');
    collapseWrap.className = 'mb-panel-collapse-wrap';
    collapseWrap.id = 'panel-body-region';

    var collapseInner = document.createElement('div');
    collapseInner.className = 'mb-panel-collapse-inner';

    var panelBody = document.createElement('div');
    panelBody.className = 'mb-panel-body';

    // --- Section 1: Fractal Power ---
    var powerSection = document.createElement('section');
    powerSection.className = 'mb-section';

    var powerRow = document.createElement('div');
    powerRow.className = 'mb-section-row';

    var powerLabel = document.createElement('label');
    powerLabel.className = 'mb-label';
    powerLabel.htmlFor = 'power-slider';
    powerLabel.innerHTML = '分形幂次 <span class="mb-label-sub">Power</span>';

    var powerValueEl = document.createElement('output');
    powerValueEl.className = 'mb-power-value';
    powerValueEl.id = 'power-value';
    powerValueEl.setAttribute('for', 'power-slider');
    powerValueEl.textContent = state.power.toFixed(2);

    powerRow.appendChild(powerLabel);
    powerRow.appendChild(powerValueEl);

    var sliderWrap = document.createElement('div');
    sliderWrap.className = 'mb-slider-wrap';

    var powerSlider = document.createElement('input');
    powerSlider.type = 'range';
    powerSlider.id = 'power-slider';
    powerSlider.className = 'mb-slider';
    powerSlider.min = String(POWER_MIN.toFixed(1));
    powerSlider.max = String(POWER_MAX.toFixed(1));
    powerSlider.step = '0.01';
    powerSlider.setAttribute('value', String(POWER_DEFAULT.toFixed(1)));
    powerSlider.value = String(POWER_DEFAULT.toFixed(1));
    powerSlider.setAttribute('aria-label', '分形幂次 Power');
    sliderWrap.appendChild(powerSlider);

    var presetRow = document.createElement('div');
    presetRow.className = 'mb-preset-row';
    presetRow.setAttribute('role', 'group');
    presetRow.setAttribute('aria-label', '分形幂次快速预设');

    var presetButtons = [];
    for (var pIdx = 0; pIdx < POWER_PRESETS.length; pIdx++) {
      var preset = POWER_PRESETS[pIdx];
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'mb-chip';
      chip.setAttribute('data-power-preset', preset.label);
      chip.title = preset.title;
      chip.textContent = preset.label;
      presetRow.appendChild(chip);
      presetButtons.push({ el: chip, value: preset.value });
    }

    powerSection.appendChild(powerRow);
    powerSection.appendChild(sliderWrap);
    powerSection.appendChild(presetRow);
    panelBody.appendChild(powerSection);

    // --- Section 2: Auto-Breathing Morph Animation ---
    var breathSection = document.createElement('section');
    breathSection.className = 'mb-section';

    var breathingToggleBtn = document.createElement('button');
    breathingToggleBtn.type = 'button';
    breathingToggleBtn.id = 'breathing-toggle';
    breathingToggleBtn.className = 'mb-breath-btn';
    breathingToggleBtn.setAttribute('aria-pressed', 'false');
    breathingToggleBtn.title = '开启/暂停自动呼吸变形动画 (Space)';
    breathingToggleBtn.innerHTML =
      '<span class="mb-breath-left">' +
      '  <span class="mb-breath-dot" aria-hidden="true"></span>' +
      '  <span class="mb-breath-labels">' +
      '    <span class="mb-breath-title">自动呼吸变形动画</span>' +
      '    <span class="mb-breath-sub">2.0 ↔ 12.0 连续生长裂变</span>' +
      '  </span>' +
      '</span>' +
      '<span class="mb-switch" aria-hidden="true">' +
      '  <span class="mb-switch-thumb"></span>' +
      '</span>';

    var speedRow = document.createElement('div');
    speedRow.className = 'mb-speed-row';
    speedRow.setAttribute('role', 'group');
    speedRow.setAttribute('aria-label', '呼吸变形速率');

    var speedLabel = document.createElement('span');
    speedLabel.className = 'mb-sub-label';
    speedLabel.textContent = '呼吸速率';

    var speedGroup = document.createElement('div');
    speedGroup.className = 'mb-segmented mb-segmented-sm';

    var speedButtons = [];
    for (var sIdx = 0; sIdx < BREATH_SPEEDS.length; sIdx++) {
      var sp = BREATH_SPEEDS[sIdx];
      var sBtn = document.createElement('button');
      sBtn.type = 'button';
      sBtn.className = 'mb-seg-btn' + (sp.value === state.breathSpeed ? ' active' : '');
      sBtn.setAttribute('data-breath-speed', String(sp.value));
      sBtn.setAttribute('aria-pressed', String(sp.value === state.breathSpeed));
      sBtn.textContent = sp.label;
      speedGroup.appendChild(sBtn);
      speedButtons.push({ el: sBtn, value: sp.value });
    }

    speedRow.appendChild(speedLabel);
    speedRow.appendChild(speedGroup);
    breathSection.appendChild(breathingToggleBtn);
    breathSection.appendChild(speedRow);
    panelBody.appendChild(breathSection);

    // --- Section 3: Material / Orbit-Trap Palette ---
    var paletteSection = document.createElement('section');
    paletteSection.className = 'mb-section';

    var paletteRow = document.createElement('div');
    paletteRow.className = 'mb-section-row';
    paletteRow.innerHTML =
      '<span class="mb-label">轨道染色 <span class="mb-label-sub">Orbit Trap</span></span>';

    var paletteGrid = document.createElement('div');
    paletteGrid.className = 'mb-palette-grid';
    paletteGrid.setAttribute('role', 'group');
    paletteGrid.setAttribute('aria-label', '分形材质配色');

    var paletteButtons = [];
    for (var cIdx = 0; cIdx < palettes.length; cIdx++) {
      var pal = palettes[cIdx];
      var pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = 'mb-palette-btn' + (cIdx === state.palette ? ' active' : '');
      pBtn.setAttribute('data-palette', String(cIdx));
      pBtn.setAttribute('aria-pressed', String(cIdx === state.palette));
      pBtn.title = pal.label + ' · ' + pal.sublabel;

      var swatchEl = document.createElement('span');
      swatchEl.className = 'mb-swatch';
      swatchEl.setAttribute('aria-hidden', 'true');
      swatchEl.style.background = pal.swatch;

      var metaEl = document.createElement('span');
      metaEl.className = 'mb-palette-meta';

      var nameEl = document.createElement('span');
      nameEl.className = 'mb-palette-name';
      nameEl.textContent = pal.label;

      var subEl = document.createElement('span');
      subEl.className = 'mb-palette-sub';
      subEl.textContent = pal.sublabel;

      metaEl.appendChild(nameEl);
      metaEl.appendChild(subEl);
      pBtn.appendChild(swatchEl);
      pBtn.appendChild(metaEl);

      paletteGrid.appendChild(pBtn);
      paletteButtons.push({ el: pBtn, index: cIdx });
    }

    paletteSection.appendChild(paletteRow);
    paletteSection.appendChild(paletteGrid);
    panelBody.appendChild(paletteSection);

    // --- Section 4: Detail Quality, Auto-Orbit & Reset ---
    var controlsSection = document.createElement('section');
    controlsSection.className = 'mb-section';

    var detailRow = document.createElement('div');
    detailRow.className = 'mb-section-row';

    var detailLabel = document.createElement('span');
    detailLabel.className = 'mb-sub-label';
    detailLabel.textContent = '细节精度';

    var detailGroup = document.createElement('div');
    detailGroup.className = 'mb-segmented';
    detailGroup.setAttribute('role', 'group');
    detailGroup.setAttribute('aria-label', '渲染细节精度');

    var detailButtons = [];
    for (var dIdx = 0; dIdx < DETAIL_LEVELS.length; dIdx++) {
      var lvl = DETAIL_LEVELS[dIdx];
      var dBtn = document.createElement('button');
      dBtn.type = 'button';
      var isDef = Math.abs(lvl.value - state.detail) < 0.01;
      dBtn.className = 'mb-seg-btn' + (isDef ? ' active' : '');
      dBtn.setAttribute('data-detail', String(lvl.value));
      dBtn.setAttribute('aria-pressed', String(isDef));
      dBtn.textContent = lvl.label;
      detailGroup.appendChild(dBtn);
      detailButtons.push({ el: dBtn, value: lvl.value });
    }

    detailRow.appendChild(detailLabel);
    detailRow.appendChild(detailGroup);

    var actionRow = document.createElement('div');
    actionRow.className = 'mb-action-row';

    var autoOrbitBtn = document.createElement('button');
    autoOrbitBtn.type = 'button';
    autoOrbitBtn.id = 'auto-orbit-toggle';
    autoOrbitBtn.className = 'mb-action-btn';
    autoOrbitBtn.setAttribute('aria-pressed', 'false');
    autoOrbitBtn.title = '开启/关闭 360° 慢速环绕旋转';
    autoOrbitBtn.appendChild(
      createSVG([
        { tag: 'circle', cx: '12', cy: '12', r: '3' },
        { tag: 'path', d: 'M19.4 15a8 8 0 1 1 .6-6' },
        { tag: 'polyline', points: '20 4 20 9 15 9' }
      ])
    );
    var orbitText = document.createElement('span');
    orbitText.textContent = '自动环绕';
    autoOrbitBtn.appendChild(orbitText);

    var resetViewBtn = document.createElement('button');
    resetViewBtn.type = 'button';
    resetViewBtn.id = 'reset-view-btn';
    resetViewBtn.className = 'mb-action-btn';
    resetViewBtn.title = '重置视角到雕塑全景 (R)';
    resetViewBtn.appendChild(
      createSVG([
        { tag: 'path', d: 'M3 12a9 9 0 1 0 3-6.7L3 8' },
        { tag: 'polyline', points: '3 3 3 8 8 8' }
      ])
    );
    var resetText = document.createElement('span');
    resetText.textContent = '重置视角';
    var resetKbd = document.createElement('kbd');
    resetKbd.className = 'mb-kbd';
    resetKbd.textContent = 'R';
    resetViewBtn.appendChild(resetText);
    resetViewBtn.appendChild(resetKbd);

    actionRow.appendChild(autoOrbitBtn);
    actionRow.appendChild(resetViewBtn);

    controlsSection.appendChild(detailRow);
    controlsSection.appendChild(actionRow);
    panelBody.appendChild(controlsSection);

    // --- Section 5: Live Telemetry Strip ---
    var telemetryEl = document.createElement('footer');
    telemetryEl.className = 'mb-telemetry';
    telemetryEl.setAttribute('aria-label', '实时渲染遥测');
    telemetryEl.innerHTML =
      '<div class="mb-telemetry-item">' +
      '  <span class="mb-telemetry-label">FPS</span>' +
      '  <span class="mb-telemetry-val" id="telemetry-fps">--</span>' +
      '</div>' +
      '<div class="mb-telemetry-item">' +
      '  <span class="mb-telemetry-label">SURFACE DE</span>' +
      '  <span class="mb-telemetry-val" id="telemetry-dist">--</span>' +
      '</div>' +
      '<div class="mb-telemetry-item">' +
      '  <span class="mb-telemetry-label">RADIUS</span>' +
      '  <span class="mb-telemetry-val" id="telemetry-radius">--</span>' +
      '</div>';
    panelBody.appendChild(telemetryEl);

    var telemetryFpsEl = telemetryEl.querySelector('#telemetry-fps');
    var telemetryDistEl = telemetryEl.querySelector('#telemetry-dist');
    var telemetryRadiusEl = telemetryEl.querySelector('#telemetry-radius');

    collapseInner.appendChild(panelBody);
    collapseWrap.appendChild(collapseInner);
    panelEl.appendChild(collapseWrap);
    hudRoot.appendChild(panelEl);

    // 3. Bottom-Left Translucent Hint Strip
    var hintStrip = document.createElement('div');
    hintStrip.className = 'mb-hint-strip';
    hintStrip.setAttribute('aria-hidden', 'true');
    hintStrip.innerHTML =
      '<span class="mb-hint-item"><kbd>拖拽</kbd> 360° 环绕</span>' +
      '<span class="mb-hint-sep">·</span>' +
      '<span class="mb-hint-item"><kbd>滚轮</kbd> 深入峡谷</span>' +
      '<span class="mb-hint-sep mb-hint-desktop">·</span>' +
      '<span class="mb-hint-item mb-hint-desktop"><kbd>右键/Shift</kbd> 平移</span>' +
      '<span class="mb-hint-sep mb-hint-desktop">·</span>' +
      '<span class="mb-hint-item mb-hint-desktop"><kbd>Space</kbd> 呼吸变形</span>' +
      '<span class="mb-hint-sep mb-hint-desktop">·</span>' +
      '<span class="mb-hint-item mb-hint-desktop"><kbd>R</kbd> 重置</span>' +
      '<span class="mb-hint-sep mb-hint-desktop">·</span>' +
      '<span class="mb-hint-item mb-hint-desktop"><kbd>H</kbd> 面板</span>';
    hudRoot.appendChild(hintStrip);

    // 4. WebGL Fallback Error Overlay
    var errorOverlay = document.createElement('div');
    errorOverlay.id = 'webgl-error';
    errorOverlay.className = 'mb-error-overlay';
    errorOverlay.setAttribute('role', 'alertdialog');
    errorOverlay.setAttribute('aria-modal', 'true');
    errorOverlay.setAttribute('aria-labelledby', 'webgl-error-title');
    errorOverlay.hidden = true;

    var errorCard = document.createElement('div');
    errorCard.className = 'mb-error-card';

    var errorIcon = document.createElement('div');
    errorIcon.className = 'mb-error-icon';
    errorIcon.setAttribute('aria-hidden', 'true');
    errorIcon.appendChild(
      createSVG([
        { tag: 'path', d: 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z' },
        { tag: 'line', x1: '12', y1: '9', x2: '12', y2: '13' },
        { tag: 'line', x1: '12', y1: '17', x2: '12.01', y2: '17' }
      ])
    );

    var errorTitle = document.createElement('h2');
    errorTitle.id = 'webgl-error-title';
    errorTitle.className = 'mb-error-title';
    errorTitle.textContent = '无法初始化 WebGL 3D 渲染';

    var errorMessageEl = document.createElement('p');
    errorMessageEl.id = 'webgl-error-message';
    errorMessageEl.className = 'mb-error-message';

    var errorTip = document.createElement('p');
    errorTip.className = 'mb-error-tip';
    errorTip.textContent =
      '请确认浏览器已开启硬件加速与 WebGL 支持，或使用最新版 Chrome / Edge / Firefox / Safari 访问。';

    errorCard.appendChild(errorIcon);
    errorCard.appendChild(errorTitle);
    errorCard.appendChild(errorMessageEl);
    errorCard.appendChild(errorTip);
    errorOverlay.appendChild(errorCard);
    hudRoot.appendChild(errorOverlay);

    host.appendChild(hudRoot);

    // =========================================================================
    // UI Sync Helpers
    // =========================================================================
    function syncPowerDOM(val) {
      var formatted = val.toFixed(2);
      var pct = ((val - POWER_MIN) / (POWER_MAX - POWER_MIN)) * 100;
      powerSlider.value = formatted;
      powerSlider.style.setProperty('--progress', pct.toFixed(2) + '%');
      powerValueEl.textContent = formatted;
      compactPowerEl.textContent = 'P ' + formatted;

      for (var i = 0; i < presetButtons.length; i++) {
        var item = presetButtons[i];
        var isMatch = Math.abs(val - item.value) < 0.08;
        if (item.el.classList.contains('active') !== isMatch) {
          item.el.classList.toggle('active', isMatch);
        }
      }
    }

    function setPower(value, opts) {
      var options = opts || {};
      var num = Number(value);
      if (!isFinite(num)) return state.power;

      var clamped = clamp(num, POWER_MIN, POWER_MAX);
      if (options.fromUser === true && state.breathing) {
        setBreathing(false);
      }

      state.power = clamped;

      if (state.breathing) {
        breathPhase = Math.asin(clamp((state.power - POWER_MID) / POWER_AMP, -1, 1));
      }

      syncPowerDOM(state.power);

      if (!options.silent && typeof cb.onPowerChange === 'function') {
        cb.onPowerChange(state.power);
      }
      return state.power;
    }

    function setBreathing(enabled) {
      var next = Boolean(enabled);
      if (next && !state.breathing) {
        // Seamless phase capture from current power so toggling ON never jumps
        var norm = clamp((state.power - POWER_MID) / POWER_AMP, -1, 1);
        breathPhase = Math.asin(norm);
      }
      state.breathing = next;
      breathingToggleBtn.classList.toggle('active', next);
      breathingToggleBtn.setAttribute('aria-pressed', String(next));
      panelEl.classList.toggle('is-breathing', next);

      if (typeof cb.onBreathingChange === 'function') {
        cb.onBreathingChange(state.breathing);
      }
      return state.breathing;
    }

    function setBreathSpeed(speed) {
      var num = Number(speed);
      if (!isFinite(num) || num <= 0) return state.breathSpeed;
      state.breathSpeed = clamp(num, 0.1, 5.0);
      for (var i = 0; i < speedButtons.length; i++) {
        var item = speedButtons[i];
        var active = Math.abs(item.value - state.breathSpeed) < 0.01;
        item.el.classList.toggle('active', active);
        item.el.setAttribute('aria-pressed', String(active));
      }
      return state.breathSpeed;
    }

    function setPalette(idx, opts) {
      var options = opts || {};
      var num = Math.round(Number(idx));
      if (!isFinite(num)) return state.palette;
      var clamped = clamp(num, 0, palettes.length - 1);
      state.palette = clamped;

      for (var i = 0; i < paletteButtons.length; i++) {
        var item = paletteButtons[i];
        var active = item.index === clamped;
        item.el.classList.toggle('active', active);
        item.el.setAttribute('aria-pressed', String(active));
      }

      if (!options.silent && typeof cb.onPaletteChange === 'function') {
        cb.onPaletteChange(state.palette);
      }
      return state.palette;
    }

    function setAutoOrbit(enabled, opts) {
      var options = opts || {};
      var next = Boolean(enabled);
      state.autoOrbit = next;
      autoOrbitBtn.classList.toggle('active', next);
      autoOrbitBtn.setAttribute('aria-pressed', String(next));

      if (!options.silent && typeof cb.onAutoOrbitChange === 'function') {
        cb.onAutoOrbitChange(state.autoOrbit);
      }
      return state.autoOrbit;
    }

    function setDetail(detailVal, opts) {
      var options = opts || {};
      var num = Number(detailVal);
      if (!isFinite(num) || num <= 0) return state.detail;
      state.detail = clamp(num, 0.5, 2.0);

      for (var i = 0; i < detailButtons.length; i++) {
        var item = detailButtons[i];
        var active = Math.abs(item.value - state.detail) < 0.01;
        item.el.classList.toggle('active', active);
        item.el.setAttribute('aria-pressed', String(active));
      }

      if (!options.silent && typeof cb.onDetailChange === 'function') {
        cb.onDetailChange(state.detail);
      }
      return state.detail;
    }

    function setCollapsed(bool) {
      var next = Boolean(bool);
      state.collapsed = next;
      panelEl.classList.toggle('is-collapsed', next);
      panelToggleBtn.setAttribute('aria-expanded', String(!next));
      panelToggleBtn.setAttribute('aria-label', next ? '展开控制面板' : '收起控制面板');
      panelToggleBtn.title = next ? '展开面板 (H)' : '收起面板 (H)';
      return state.collapsed;
    }

    function setTelemetry(data) {
      if (!data || typeof data !== 'object') return;

      if (typeof data.fps === 'number' && isFinite(data.fps)) {
        var fpsText = String(Math.max(0, Math.round(data.fps)));
        if (fpsText !== lastTelemetry.fps) {
          lastTelemetry.fps = fpsText;
          telemetryFpsEl.textContent = fpsText;
        }
      }

      var rawDist =
        typeof data.surfaceDist === 'number'
          ? data.surfaceDist
          : typeof data.dist === 'number'
            ? data.dist
            : NaN;
      if (isFinite(rawDist)) {
        var safeDist = Math.max(0, rawDist);
        var distText = safeDist < 0.01 ? safeDist.toFixed(4) : safeDist.toFixed(3);
        if (distText !== lastTelemetry.dist) {
          lastTelemetry.dist = distText;
          telemetryDistEl.textContent = distText;
        }
      }

      if (typeof data.radius === 'number' && isFinite(data.radius)) {
        var radiusText = Math.max(0, data.radius).toFixed(2);
        if (radiusText !== lastTelemetry.radius) {
          lastTelemetry.radius = radiusText;
          telemetryRadiusEl.textContent = radiusText;
        }
      }
    }

    function showError(message) {
      errorMessageEl.textContent =
        message && String(message).trim()
          ? String(message)
          : 'WebGL 上下文不可用，无法启动实时 Raymarching 着色器。';
      errorOverlay.hidden = false;
    }

    function triggerResetView() {
      if (typeof cb.onResetView === 'function') {
        cb.onResetView();
      }
    }

    function update(dt) {
      if (!state.breathing) return;
      if (typeof dt !== 'number' || !isFinite(dt) || dt <= 0) return;

      var safeDt = Math.min(dt, 0.1);
      breathPhase += safeDt * BASE_BREATH_RATE * state.breathSpeed;
      if (breathPhase > TWO_PI || breathPhase < -TWO_PI) {
        breathPhase = breathPhase % TWO_PI;
      }

      var nextPower = clamp(
        POWER_MID + POWER_AMP * Math.sin(breathPhase),
        POWER_MIN,
        POWER_MAX
      );
      state.power = nextPower;
      syncPowerDOM(state.power);

      if (typeof cb.onPowerChange === 'function') {
        cb.onPowerChange(state.power);
      }
    }

    function getState() {
      return {
        power: state.power,
        breathing: state.breathing,
        breathSpeed: state.breathSpeed,
        palette: state.palette,
        autoOrbit: state.autoOrbit,
        detail: state.detail,
        collapsed: state.collapsed
      };
    }

    function destroy() {
      for (var i = 0; i < cleanups.length; i++) {
        cleanups[i]();
      }
      cleanups.length = 0;
      if (hudRoot.parentNode) {
        hudRoot.parentNode.removeChild(hudRoot);
      }
    }

    // =========================================================================
    // Bind Events & Isolation
    // =========================================================================
    stopBubble(panelEl);
    stopBubble(errorOverlay);

    // Pause breathing immediately when user grabs slider thumb so it never fights cursor
    function pauseBreathingOnGrab() {
      if (state.breathing) {
        setBreathing(false);
      }
    }
    on(powerSlider, 'pointerdown', pauseBreathingOnGrab);
    on(powerSlider, 'mousedown', pauseBreathingOnGrab);
    on(powerSlider, 'touchstart', pauseBreathingOnGrab, { passive: true });

    on(powerSlider, 'input', function () {
      setPower(parseFloat(powerSlider.value), { fromUser: true });
    });

    for (var pi = 0; pi < presetButtons.length; pi++) {
      (function (presetItem) {
        on(presetItem.el, 'click', function () {
          setPower(presetItem.value, { fromUser: true });
        });
      })(presetButtons[pi]);
    }

    on(breathingToggleBtn, 'click', function () {
      setBreathing(!state.breathing);
    });

    for (var si = 0; si < speedButtons.length; si++) {
      (function (speedItem) {
        on(speedItem.el, 'click', function () {
          setBreathSpeed(speedItem.value);
        });
      })(speedButtons[si]);
    }

    for (var ci = 0; ci < paletteButtons.length; ci++) {
      (function (palItem) {
        on(palItem.el, 'click', function () {
          setPalette(palItem.index);
        });
      })(paletteButtons[ci]);
    }

    for (var di = 0; di < detailButtons.length; di++) {
      (function (detailItem) {
        on(detailItem.el, 'click', function () {
          setDetail(detailItem.value);
        });
      })(detailButtons[di]);
    }

    on(autoOrbitBtn, 'click', function () {
      setAutoOrbit(!state.autoOrbit);
    });

    on(resetViewBtn, 'click', function () {
      triggerResetView();
    });

    on(panelToggleBtn, 'click', function () {
      setCollapsed(!state.collapsed);
    });

    on(global, 'keydown', function (e) {
      if (!errorOverlay.hidden) return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (isTypingElement(e.target)) return;

      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        setBreathing(!state.breathing);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        triggerResetView();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setCollapsed(!state.collapsed);
      }
    });

    // Initialize visual slider track fill & active preset chip
    syncPowerDOM(state.power);

    return {
      update: update,
      getState: getState,
      setPower: setPower,
      setBreathing: setBreathing,
      setBreathSpeed: setBreathSpeed,
      setPalette: setPalette,
      setAutoOrbit: setAutoOrbit,
      setDetail: setDetail,
      setCollapsed: setCollapsed,
      setTelemetry: setTelemetry,
      showError: showError,
      destroy: destroy
    };
  }

  global.MandelbulbUI = {
    createUIController: createUIController
  };
})(window);
