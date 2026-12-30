(function(MB) {
  'use strict';

  // =========================================================================
  // 1. MODULE STATE
  // =========================================================================
  var initialized = false;
  var suppressSound = false;

  var dom = {};
  var engine = null;

  var orderQueue = [];
  var currentOrderIdx = 0;
  var currentOrder = null;
  var orderInstanceCounter = 0;
  var currentOrderInstanceId = 0;

  var history = [];
  var lastEvaluation = null;
  var lastMixAction = null;

  var bookOpen = false;
  var activeBookRecipeId = null;
  var resultOpen = false;

  var activePourBtn = null;
  var activePourPointerId = null;
  var activePourKey = null;

  var overflowTimer = null;
  var shakeFrameTimer = null;
  var toastTimer = null;
  var resultAudioTimer = null;

  // =========================================================================
  // 2. HELPERS
  // =========================================================================
  function byId(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRichText(str) {
    // Convert **bold** spans safely after HTML-escaping
    return escapeHtml(str).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  }

  function safeAudio(methodName) {
    if (suppressSound || !MB.Audio || typeof MB.Audio[methodName] !== 'function') {
      return undefined;
    }
    var args = Array.prototype.slice.call(arguments, 1);
    try {
      return MB.Audio[methodName].apply(MB.Audio, args);
    } catch (_) {
      return undefined;
    }
  }

  function getSvg(methodName, arg) {
    if (!MB.SVG || typeof MB.SVG[methodName] !== 'function') {
      return '';
    }
    return MB.SVG[methodName](arg);
  }

  function computeCurrentReputation() {
    if (typeof MB.computeReputation === 'function') {
      return MB.computeReputation(history);
    }
    return {
      avgStars: 0,
      totalTips: 0,
      servedCount: history.length,
      rankTitleZh: '实习学徒'
    };
  }

  function formatStarsHtml(stars) {
    var val = typeof stars === 'number' && !isNaN(stars) ? Math.max(0, Math.min(5, stars)) : 0;
    var full = Math.floor(val);
    var half = (val - full) >= 0.25 ? 1 : 0;
    var empty = Math.max(0, 5 - full - half);
    var glyphs = '';
    var i;
    for (i = 0; i < full; i++) {
      glyphs += '<span class="star-glyph star-full" aria-hidden="true">★</span>';
    }
    if (half) {
      glyphs += '<span class="star-glyph star-half" aria-hidden="true">★</span>';
    }
    for (i = 0; i < empty; i++) {
      glyphs += '<span class="star-glyph star-empty" aria-hidden="true">☆</span>';
    }
    return (
      '<span class="stars-icons" aria-label="星级评价 ' + val.toFixed(1) + ' 星">' +
        glyphs +
      '</span>' +
      '<span class="stars-numeric">' + val.toFixed(1) + '</span>'
    );
  }

  function showToast(message, variant) {
    if (!dom.barToast) {
      return;
    }
    dom.barToast.textContent = message;
    dom.barToast.classList.remove('toast-warn', 'toast-accent', 'toast-info');
    if (variant === 'warn') {
      dom.barToast.classList.add('toast-warn');
    } else if (variant === 'accent') {
      dom.barToast.classList.add('toast-accent');
    } else {
      dom.barToast.classList.add('toast-info');
    }
    dom.barToast.classList.add('is-visible');

    if (toastTimer !== null) {
      clearTimeout(toastTimer);
    }
    toastTimer = setTimeout(function() {
      toastTimer = null;
      if (dom.barToast) {
        dom.barToast.classList.remove('is-visible');
      }
    }, 2400);
  }

  function hideOverflowBanner() {
    if (overflowTimer !== null) {
      clearTimeout(overflowTimer);
      overflowTimer = null;
    }
    if (dom.overflowBanner) {
      dom.overflowBanner.classList.remove('is-visible');
    }
  }

  function triggerStageShake() {
    var target = dom.stageFrame;
    if (!target) {
      return;
    }
    target.classList.remove('is-shaking');
    // Force layout reflow so consecutive overflows re-trigger shake cleanly
    void target.offsetWidth;
    target.classList.add('is-shaking');
    if (typeof target.animate === 'function') {
      try {
        target.animate(
          [
            { transform: 'translate3d(0, 0, 0)' },
            { transform: 'translate3d(-5px, 0, 0)' },
            { transform: 'translate3d(5px, 0, 0)' },
            { transform: 'translate3d(-3px, 0, 0)' },
            { transform: 'translate3d(3px, 0, 0)' },
            { transform: 'translate3d(0, 0, 0)' }
          ],
          { duration: 360, easing: 'ease-out' }
        );
      } catch (_) {}
    }
    if (shakeFrameTimer !== null) {
      clearTimeout(shakeFrameTimer);
    }
    shakeFrameTimer = setTimeout(function() {
      shakeFrameTimer = null;
      if (target) {
        target.classList.remove('is-shaking');
      }
    }, 460);
  }

  // =========================================================================
  // 3. ENGINE CALLBACK BRIDGES
  // =========================================================================
  function handleEngineSound(event, payload) {
    if (suppressSound || !MB.Audio) {
      return;
    }
    var p = payload || {};
    switch (event) {
      case 'pour_start':
        safeAudio(
          'startPour',
          typeof p.fillRatio === 'number' ? p.fillRatio : 0,
          Boolean(p.isCarbonated || p.carbonated)
        );
        break;
      case 'pour_update':
        safeAudio('updatePour', typeof p.fillRatio === 'number' ? p.fillRatio : 0);
        break;
      case 'pour_stop':
        safeAudio('stopPour');
        break;
      case 'ice_clink':
        safeAudio('playIceClink', typeof p.intensity === 'number' ? p.intensity : 0.7);
        break;
      case 'garnish':
        safeAudio('playGarnish');
        break;
      case 'salt_rim':
        safeAudio(p.enabled ? 'playGarnish' : 'playClick');
        break;
      case 'glass_change':
        safeAudio('playClick');
        break;
      case 'stir':
        safeAudio('playStir');
        break;
      case 'shake':
        safeAudio('playShake');
        break;
      case 'overflow':
        safeAudio('playOverflow');
        break;
      default:
        if (typeof MB.Audio.handleEngineSound === 'function') {
          try {
            MB.Audio.handleEngineSound(event, p);
          } catch (_) {}
        }
        break;
    }
  }

  function handleEngineOverflow(info) {
    var maxMl = info && typeof info.maxVolumeMl === 'number'
      ? Math.round(info.maxVolumeMl)
      : (engine ? Math.round(engine.maxVolumeMl) : 300);

    clearPourButtonVisual();

    if (dom.overflowBannerText) {
      var hasIconSpan = dom.overflowBanner && dom.overflowBanner.querySelector('.overflow-banner-icon');
      dom.overflowBannerText.textContent =
        (hasIconSpan ? '' : '⚠ ') +
        '溢出警告！杯子已达上限（' + maxMl + 'ml），倒洒将被扣分！';
    }
    if (dom.overflowBanner) {
      dom.overflowBanner.classList.add('is-visible');
    }
    triggerStageShake();

    if (overflowTimer !== null) {
      clearTimeout(overflowTimer);
    }
    overflowTimer = setTimeout(function() {
      overflowTimer = null;
      if (dom.overflowBanner) {
        dom.overflowBanner.classList.remove('is-visible');
      }
    }, 3200);
  }

  function handleEngineActionComplete(actionName) {
    if (dom.btnStir) {
      dom.btnStir.classList.remove('is-busy', 'is-active');
    }
    if (dom.btnShake) {
      dom.btnShake.classList.remove('is-busy', 'is-active');
    }
    if (actionName === 'stir') {
      lastMixAction = 'stir';
    } else if (actionName === 'shake') {
      lastMixAction = 'shake';
    }
    if (engine) {
      updateTelemetry(engine.getDrinkState());
    }
  }

  function handleEngineStateChange(state) {
    if (!state) {
      return;
    }
    if (engine && !engine.pouringIngredientId && activePourBtn) {
      clearPourButtonVisual();
    }
    updateTelemetry(state);
    syncControlStates(state);
  }

  // =========================================================================
  // 4. UI RENDERING — SHELVES & CONTROLS
  // =========================================================================
  function hydrateStaticIcons() {
    var toolSlots = document.querySelectorAll('[data-tool-icon], [data-icon]');
    for (var i = 0; i < toolSlots.length; i++) {
      var slot = toolSlots[i];
      var iconName = slot.getAttribute('data-tool-icon') || slot.getAttribute('data-icon');
      if (iconName && !slot.innerHTML.trim()) {
        slot.innerHTML = getSvg('toolIcon', iconName);
      }
    }

    var buttonToolMap = [
      { el: dom.btnRecipeBook, icon: 'book' },
      { el: dom.btnStir, icon: 'stir' },
      { el: dom.btnShake, icon: 'shake' },
      { el: dom.btnDump, icon: 'dump' }
    ];
    for (var j = 0; j < buttonToolMap.length; j++) {
      var pair = buttonToolMap[j];
      if (!pair.el) {
        continue;
      }
      var iconWrap = pair.el.querySelector('.btn-icon, .icon-slot');
      if (iconWrap && !iconWrap.innerHTML.trim()) {
        iconWrap.innerHTML = getSvg('toolIcon', pair.icon);
      }
    }
  }

  function renderGlassSelector() {
    if (!dom.glassSelector || !MB.GLASSES || !MB.GLASS_ORDER) {
      return;
    }
    var glassShortLabels = {
      highball: '高球杯',
      rocks: '古典杯',
      coupe: '碟形杯'
    };
    var html = '';
    for (var i = 0; i < MB.GLASS_ORDER.length; i++) {
      var id = MB.GLASS_ORDER[i];
      var g = MB.GLASSES[id];
      if (!g) {
        continue;
      }
      var shortName = glassShortLabels[id] || g.nameZh;
      html +=
        '<button type="button" class="prep-chip selector-btn glass-btn" data-glass-id="' + escapeHtml(id) + '" ' +
          'title="' + escapeHtml(g.nameZh + ' — ' + (g.description || '')) + '" aria-pressed="false">' +
          getSvg('glassIcon', id) +
          '<span>' + escapeHtml(shortName) + '</span>' +
          '<small class="chip-sub">' + escapeHtml(g.maxVolumeMl + 'ml') + '</small>' +
        '</button>';
    }
    dom.glassSelector.innerHTML = html;

    dom.glassSelector.addEventListener('click', function(e) {
      var btn = e.target.closest('[data-glass-id]');
      if (!btn || !engine) {
        return;
      }
      safeAudio('unlock');
      stopActivePour();

      var glassId = btn.getAttribute('data-glass-id');
      var glassInfo = MB.GLASSES[glassId];
      if (!glassInfo) {
        return;
      }
      if (engine.glassId === glassId) {
        safeAudio('playClick');
        return;
      }

      var hadContents =
        engine.totalVolumeMl > 0.5 ||
        engine.iceType !== 'none' ||
        engine.garnishes.length > 0 ||
        engine.saltRim;

      lastMixAction = null;
      hideOverflowBanner();
      clearActionBusyStates();
      engine.setGlass(glassId);
      syncControlStates(engine.getDrinkState());

      if (hadContents) {
        showToast('已更换为' + glassInfo.nameZh + '并清空杯中酒液', 'info');
      } else {
        showToast('已选用' + glassInfo.nameZh + '（上限 ' + glassInfo.maxVolumeMl + 'ml）', 'info');
      }
    });
  }

  function renderIceSelector() {
    if (!dom.iceSelector || !MB.ICE_TYPES || !MB.ICE_ORDER) {
      return;
    }
    var html = '';
    for (var i = 0; i < MB.ICE_ORDER.length; i++) {
      var id = MB.ICE_ORDER[i];
      var ice = MB.ICE_TYPES[id];
      if (!ice) {
        continue;
      }
      html +=
        '<button type="button" class="prep-chip selector-btn ice-btn" data-ice-id="' + escapeHtml(id) + '" ' +
          'title="' + escapeHtml(ice.description || ice.nameZh) + '" aria-pressed="false">' +
          getSvg('iceIcon', id) +
          '<span>' + escapeHtml(ice.nameZh) + '</span>' +
        '</button>';
    }
    dom.iceSelector.innerHTML = html;

    dom.iceSelector.addEventListener('click', function(e) {
      var btn = e.target.closest('[data-ice-id]');
      if (!btn || !engine) {
        return;
      }
      safeAudio('unlock');
      var iceId = btn.getAttribute('data-ice-id');
      if (!MB.ICE_TYPES[iceId]) {
        return;
      }
      engine.setIce(iceId);
      if (iceId === 'none') {
        safeAudio('playClick');
      }
      syncControlStates(engine.getDrinkState());
    });
  }

  function renderGarnishSelector() {
    if (!dom.garnishSelector || !MB.GARNISHES || !MB.GARNISH_ORDER) {
      return;
    }
    var html = '';
    for (var i = 0; i < MB.GARNISH_ORDER.length; i++) {
      var id = MB.GARNISH_ORDER[i];
      var g = MB.GARNISHES[id];
      if (!g) {
        continue;
      }
      html +=
        '<button type="button" class="prep-chip selector-btn garnish-btn" data-garnish-id="' + escapeHtml(id) + '" ' +
          'title="' + escapeHtml(g.description || g.nameZh) + '" aria-pressed="false">' +
          getSvg('garnishIcon', id) +
          '<span>' + escapeHtml(g.nameZh) + '</span>' +
        '</button>';
    }

    // Salt Rim (盐边) toggle button
    html +=
      '<button type="button" id="btn-salt-rim" class="prep-chip prep-chip-salt selector-btn garnish-btn salt-rim-btn" ' +
        'data-salt-rim="true" title="沿杯口细密抹上一圈海盐霜（玛格丽特灵魂标配）" aria-pressed="false">' +
        getSvg('garnishIcon', 'salt_rim') +
        '<span>盐边 · Salt Rim</span>' +
      '</button>';

    dom.garnishSelector.innerHTML = html;

    dom.garnishSelector.addEventListener('click', function(e) {
      if (!engine) {
        return;
      }
      var saltBtn = e.target.closest('#btn-salt-rim, [data-salt-rim]');
      if (saltBtn) {
        safeAudio('unlock');
        engine.toggleSaltRim();
        syncControlStates(engine.getDrinkState());
        return;
      }

      var garnishBtn = e.target.closest('[data-garnish-id]');
      if (garnishBtn) {
        safeAudio('unlock');
        var garnishId = garnishBtn.getAttribute('data-garnish-id');
        engine.toggleGarnish(garnishId);
        syncControlStates(engine.getDrinkState());
      }
    });
  }

  function getBottleBadgeHtml(ingredientId) {
    if (ingredientId === 'tonic_water') {
      return '<span class="bottle-badge bottle-badge-tonic">含奎宁</span>';
    }
    if (ingredientId === 'soda_water') {
      return '<span class="bottle-badge bottle-badge-soda" style="background:linear-gradient(180deg,#1c6496 0%,#103d5e 100%);border-color:#7fd4ff;color:#e8f8ff;">无味气泡</span>';
    }
    if (ingredientId === 'angostura_bitters') {
      return '<span class="bottle-badge" style="background:linear-gradient(180deg,#7a4218 0%,#4d250a 100%);border-color:#e8ba66;color:#fff2d6;">慢速滴倒</span>';
    }
    return '';
  }

  function createBottleButtonHtml(ingredient) {
    var tip =
      ingredient.nameZh + '（' + ingredient.nameEn + '）— ' +
      (ingredient.noteZh || '') + ' [长按倾倒]';
    return (
      '<button type="button" class="bottle-btn" ' +
        'data-ingredient-id="' + escapeHtml(ingredient.id) + '" ' +
        'data-shelf="' + escapeHtml(ingredient.shelf || 'top') + '" ' +
        'title="' + escapeHtml(tip) + '" ' +
        'aria-label="长按倒酒：' + escapeHtml(ingredient.nameZh) + '">' +
        getBottleBadgeHtml(ingredient.id) +
        '<span class="bottle-svg-wrap">' + getSvg('bottle', ingredient.id) + '</span>' +
        '<span class="bottle-name">' + escapeHtml(ingredient.nameZh) + '</span>' +
        '<span class="bottle-sub">' + escapeHtml(ingredient.shortLabel) + '</span>' +
      '</button>'
    );
  }

  function renderBottleShelves() {
    if (!MB.INGREDIENTS || !MB.INGREDIENT_ORDER) {
      return;
    }
    var topHtml = '';
    var railHtml = '';

    for (var i = 0; i < MB.INGREDIENT_ORDER.length; i++) {
      var id = MB.INGREDIENT_ORDER[i];
      var ing = MB.INGREDIENTS[id];
      if (!ing) {
        continue;
      }
      var btnHtml = createBottleButtonHtml(ing);
      if (ing.shelf === 'rail') {
        railHtml += btnHtml;
      } else {
        topHtml += btnHtml;
      }
    }

    if (dom.shelfTop) {
      dom.shelfTop.innerHTML = topHtml;
    }
    if (dom.shelfRail) {
      dom.shelfRail.innerHTML = railHtml;
    }

    var allBtns = document.querySelectorAll('.bottle-btn');
    for (var b = 0; b < allBtns.length; b++) {
      bindBottleButton(allBtns[b]);
    }
  }

  function clearPourButtonVisual() {
    if (activePourBtn) {
      activePourBtn.classList.remove('is-pouring');
    }
    activePourBtn = null;
    activePourPointerId = null;
    activePourKey = null;
  }

  function stopActivePour() {
    if (activePourBtn && activePourPointerId !== null) {
      try {
        if (typeof activePourBtn.releasePointerCapture === 'function') {
          activePourBtn.releasePointerCapture(activePourPointerId);
        }
      } catch (_) {}
    }
    clearPourButtonVisual();
    if (engine) {
      engine.stopPour();
    }
  }

  function startBottlePour(btn, ingredientId, pointerId, keyCode) {
    if (!engine || bookOpen || resultOpen) {
      return;
    }
    safeAudio('unlock');

    if (engine.animMode === 'shake') {
      showToast('正在摇壶中，稍候片刻再倒酒！', 'info');
      return;
    }

    // Cleanly end any previous active pour first
    if (activePourBtn && activePourBtn !== btn) {
      stopActivePour();
    }

    activePourBtn = btn;
    activePourPointerId = pointerId !== undefined ? pointerId : null;
    activePourKey = keyCode || null;
    btn.classList.add('is-pouring');

    var started = engine.startPour(ingredientId);
    if (!started) {
      // e.g. glass already full -> overflow triggered immediately, release visual state
      clearPourButtonVisual();
    }
  }

  function bindBottleButton(btn) {
    var ingredientId = btn.getAttribute('data-ingredient-id');

    btn.addEventListener('pointerdown', function(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) {
        return;
      }
      e.preventDefault();
      if (typeof btn.setPointerCapture === 'function') {
        try {
          btn.setPointerCapture(e.pointerId);
        } catch (_) {}
      }
      startBottlePour(btn, ingredientId, e.pointerId, null);
    });

    btn.addEventListener('pointerup', function(e) {
      if (activePourBtn === btn || (activePourPointerId !== null && e.pointerId === activePourPointerId)) {
        stopActivePour();
      }
    });

    btn.addEventListener('pointercancel', function() {
      if (activePourBtn === btn) {
        stopActivePour();
      }
    });

    btn.addEventListener('lostpointercapture', function() {
      if (activePourBtn === btn) {
        stopActivePour();
      }
    });

    btn.addEventListener('contextmenu', function(e) {
      e.preventDefault();
    });

    // Keyboard press-and-hold support (Space / Enter)
    btn.addEventListener('keydown', function(e) {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
        e.preventDefault();
        startBottlePour(btn, ingredientId, null, e.key);
      }
    });

    btn.addEventListener('keyup', function(e) {
      if (activePourBtn === btn && activePourKey && e.key === activePourKey) {
        e.preventDefault();
        stopActivePour();
      }
    });

    btn.addEventListener('blur', function() {
      if (activePourBtn === btn) {
        stopActivePour();
      }
    });
  }

  // =========================================================================
  // 5. LIVE TELEMETRY & CONTROL SYNC
  // =========================================================================
  function syncControlStates(state) {
    if (!state) {
      return;
    }

    if (dom.glassSelector) {
      var glassBtns = dom.glassSelector.querySelectorAll('[data-glass-id]');
      for (var i = 0; i < glassBtns.length; i++) {
        var gActive = glassBtns[i].getAttribute('data-glass-id') === state.glassId;
        glassBtns[i].classList.toggle('is-active', gActive);
        glassBtns[i].setAttribute('aria-pressed', gActive ? 'true' : 'false');
      }
    }

    if (dom.iceSelector) {
      var iceBtns = dom.iceSelector.querySelectorAll('[data-ice-id]');
      for (var j = 0; j < iceBtns.length; j++) {
        var iActive = iceBtns[j].getAttribute('data-ice-id') === state.iceType;
        iceBtns[j].classList.toggle('is-active', iActive);
        iceBtns[j].setAttribute('aria-pressed', iActive ? 'true' : 'false');
      }
    }

    if (dom.garnishSelector) {
      var garnishes = Array.isArray(state.garnishes) ? state.garnishes : [];
      var gBtns = dom.garnishSelector.querySelectorAll('[data-garnish-id]');
      for (var k = 0; k < gBtns.length; k++) {
        var gid = gBtns[k].getAttribute('data-garnish-id');
        var isOn = garnishes.indexOf(gid) !== -1;
        gBtns[k].classList.toggle('is-active', isOn);
        gBtns[k].setAttribute('aria-pressed', isOn ? 'true' : 'false');
      }

      var saltBtn = byId('btn-salt-rim');
      if (saltBtn) {
        var saltOn = Boolean(state.saltRim);
        saltBtn.classList.toggle('is-active', saltOn);
        saltBtn.setAttribute('aria-pressed', saltOn ? 'true' : 'false');
      }
    }
  }

  function updateTelemetry(state) {
    if (!state) {
      return;
    }
    var total = typeof state.totalVolumeMl === 'number' ? state.totalVolumeMl : 0;
    var max = typeof state.maxVolumeMl === 'number' && state.maxVolumeMl > 0 ? state.maxVolumeMl : 300;
    var pct = Math.max(0, Math.min(100, (total / max) * 100));

    var isDanger = pct >= 90 || Boolean(state.overflowed);
    var isWarn = !isDanger && pct >= 75;

    if (dom.volumeReadout) {
      dom.volumeReadout.textContent = Math.round(total) + ' / ' + Math.round(max) + ' ml';
      dom.volumeReadout.classList.toggle('is-danger', isDanger);
      dom.volumeReadout.classList.toggle('is-overflow', Boolean(state.overflowed));
    }

    if (dom.volumeBarFill) {
      dom.volumeBarFill.style.width = pct.toFixed(1) + '%';
      dom.volumeBarFill.classList.toggle('is-danger', isDanger);
      dom.volumeBarFill.classList.toggle('is-overflow', Boolean(state.overflowed));
      dom.volumeBarFill.classList.toggle('is-near-full', isWarn);
      dom.volumeBarFill.classList.toggle('is-warning', isWarn);
    }

    if (dom.mixStatusPill) {
      var statusText = '等待调酒';
      var statusClasses = [];
      if (engine && engine.animMode === 'stir') {
        statusText = '搅拌中…';
        statusClasses = ['is-busy', 'is-animating'];
      } else if (engine && engine.animMode === 'shake') {
        statusText = '摇晃中…';
        statusClasses = ['is-busy', 'is-animating'];
      } else if (total >= 1) {
        var wellMixed = (state.mixingProgress >= 0.85) && (state.stirred || state.shaken);
        if (!wellMixed) {
          statusText = '分层未混匀';
          statusClasses = ['is-warn'];
        } else if (state.shaken && (!state.stirred || lastMixAction === 'shake')) {
          statusText = '已摇匀';
          statusClasses = ['is-mixed', 'is-shaken'];
        } else if (state.stirred) {
          statusText = '已搅拌';
          statusClasses = ['is-mixed', 'is-stirred'];
        } else {
          statusText = '已摇匀';
          statusClasses = ['is-mixed', 'is-shaken'];
        }
      }
      dom.mixStatusPill.textContent = statusText;
      dom.mixStatusPill.classList.remove('is-mixed', 'is-stirred', 'is-shaken', 'is-busy', 'is-animating', 'is-warn');
      for (var cIdx = 0; cIdx < statusClasses.length; cIdx++) {
        dom.mixStatusPill.classList.add(statusClasses[cIdx]);
      }
    }

    if (dom.pourChips) {
      var pours = state.pours || {};
      var keys = Object.keys(pours);
      var chipsHtml = '';

      for (var i = 0; i < keys.length; i++) {
        var ingId = keys[i];
        var ml = pours[ingId];
        if (typeof ml !== 'number' || ml < 0.5) {
          continue;
        }
        var ing = MB.INGREDIENTS && MB.INGREDIENTS[ingId];
        var nameZh = ing ? ing.nameZh : ingId;
        var colorHex = ing && ing.colorHex ? ing.colorHex : '#e6c280';
        chipsHtml +=
          '<span class="pour-chip" data-ingredient-id="' + escapeHtml(ingId) + '">' +
            '<span class="pour-chip-dot" style="background:' + escapeHtml(colorHex) + ';"></span>' +
            '<span class="pour-chip-name">' + escapeHtml(nameZh) + '</span>' +
            '<span class="pour-chip-ml">' + Math.round(ml) + 'ml</span>' +
          '</span>';
      }

      if (!chipsHtml) {
        chipsHtml = '<span class="pour-chips-empty">长按右侧酒瓶开始倒酒…</span>';
      }
      dom.pourChips.innerHTML = chipsHtml;
    }
  }

  function updateReputationHud() {
    var rep = computeCurrentReputation();
    if (dom.statRank) {
      dom.statRank.textContent = rep.rankTitleZh;
    }
    if (dom.statStars) {
      dom.statStars.textContent = rep.servedCount > 0 ? rep.avgStars.toFixed(1) : '—';
    }
    if (dom.statTips) {
      dom.statTips.textContent = '$' + rep.totalTips;
    }
    if (dom.statServed) {
      dom.statServed.textContent = String(rep.servedCount);
    }
  }

  function updateAudioButtons() {
    var muted = Boolean(MB.Audio && MB.Audio.muted);
    var bgmOn = Boolean(MB.Audio && MB.Audio.bgmEnabled);

    if (dom.btnMute) {
      dom.btnMute.classList.toggle('is-muted', muted);
      dom.btnMute.classList.toggle('is-active', !muted);
      dom.btnMute.setAttribute('aria-pressed', muted ? 'false' : 'true');
      dom.btnMute.title = muted ? '开启吧台音效' : '静音';

      var muteIconSlot = dom.btnMute.querySelector('.btn-icon, .icon-slot');
      var muteLabelSlot = dom.btnMute.querySelector('.btn-label');
      if (muteIconSlot) {
        muteIconSlot.innerHTML = getSvg('toolIcon', muted ? 'sound_off' : 'sound_on');
        if (muteLabelSlot) {
          muteLabelSlot.textContent = muted ? '已静音' : '音效';
        }
      } else {
        dom.btnMute.innerHTML =
          '<span class="btn-icon">' + getSvg('toolIcon', muted ? 'sound_off' : 'sound_on') + '</span>' +
          '<span class="btn-label">' + (muted ? '已静音' : '音效') + '</span>';
      }
    }

    if (dom.btnBgm) {
      dom.btnBgm.classList.toggle('is-active', bgmOn);
      dom.btnBgm.setAttribute('aria-pressed', bgmOn ? 'true' : 'false');
      dom.btnBgm.title = bgmOn ? '关闭深夜爵士背景音乐' : '开启深夜爵士背景音乐';

      var bgmIconSlot = dom.btnBgm.querySelector('.btn-icon, .icon-slot');
      var bgmLabelSlot = dom.btnBgm.querySelector('.btn-label');
      if (bgmIconSlot) {
        bgmIconSlot.innerHTML = getSvg('toolIcon', 'music');
        if (bgmLabelSlot) {
          bgmLabelSlot.textContent = bgmOn ? '爵士开' : '爵士乐';
        }
      } else {
        dom.btnBgm.innerHTML =
          '<span class="btn-icon">' + getSvg('toolIcon', 'music') + '</span>' +
          '<span class="btn-label">' + (bgmOn ? '爵士开' : '爵士乐') + '</span>';
      }
    }
  }

  function clearActionBusyStates() {
    if (dom.btnStir) {
      dom.btnStir.classList.remove('is-busy', 'is-active');
    }
    if (dom.btnShake) {
      dom.btnShake.classList.remove('is-busy', 'is-active');
    }
  }

  // =========================================================================
  // 6. ORDER QUEUE & PATRON LIFECYCLE
  // =========================================================================
  function ensureQueueBuffer() {
    if (currentOrderIdx >= orderQueue.length - 4) {
      var extra = MB.createOrderQueue(16);
      for (var i = 0; i < extra.length; i++) {
        orderQueue.push(extra[i]);
      }
    }
  }

  function renderPatronOrder(order) {
    if (!order || !order.patron || !order.recipe) {
      return;
    }
    var patron = order.patron;
    var recipe = order.recipe;

    if (dom.patronAvatar) {
      dom.patronAvatar.innerHTML = getSvg('patronAvatar', patron.avatarKey || patron.id);
    }
    if (dom.patronName) {
      dom.patronName.textContent = patron.nameZh || '';
    }
    if (dom.patronTitle) {
      dom.patronTitle.textContent = patron.titleZh || '';
    }
    if (dom.patronMood) {
      dom.patronMood.textContent = patron.moodTag || '';
    }
    if (dom.patronDialogue) {
      dom.patronDialogue.textContent = order.dialogue || '';
    }
    if (dom.orderDrinkName) {
      dom.orderDrinkName.textContent = recipe.nameZh || '';
    }
    if (dom.orderDrinkEn) {
      dom.orderDrinkEn.textContent = recipe.nameEn || '';
    }
  }

  function loadOrder(order, isSilent, keepInstanceId) {
    if (!order || !order.recipe) {
      return;
    }
    stopActivePour();
    hideOverflowBanner();
    clearActionBusyStates();

    currentOrder = order;
    lastMixAction = null;
    if (!keepInstanceId) {
      orderInstanceCounter += 1;
      currentOrderInstanceId = orderInstanceCounter;
    }

    renderPatronOrder(order);

    if (engine) {
      var prevSuppress = suppressSound;
      if (isSilent) {
        suppressSound = true;
      }
      engine.setGlass(order.recipe.glassId);
      suppressSound = prevSuppress;

      var freshState = engine.getDrinkState();
      updateTelemetry(freshState);
      syncControlStates(freshState);
    }

    // Keep recipe book TOC badge synced if book is open
    if (bookOpen) {
      renderBookToc();
    }
  }

  function advanceToNextGuest() {
    currentOrderIdx += 1;
    ensureQueueBuffer();
    var nextOrder = orderQueue[currentOrderIdx];
    loadOrder(nextOrder, true, false);
  }

  // =========================================================================
  // 7. ACTION DOCK HANDLERS
  // =========================================================================
  function handleStirClick() {
    if (!engine || bookOpen || resultOpen) {
      return;
    }
    safeAudio('unlock');
    stopActivePour();

    if (engine.totalVolumeMl < 1) {
      safeAudio('playClick');
      showToast('杯子还是空的，先倒点酒再搅拌吧！', 'warn');
      return;
    }
    if (engine.animMode !== 'idle') {
      showToast('正在调制中，请稍候片刻…', 'info');
      return;
    }

    var started = engine.triggerStir();
    if (started) {
      lastMixAction = 'stir';
      if (dom.btnStir) {
        dom.btnStir.classList.add('is-busy', 'is-active');
      }
      updateTelemetry(engine.getDrinkState());
    }
  }

  function handleShakeClick() {
    if (!engine || bookOpen || resultOpen) {
      return;
    }
    safeAudio('unlock');
    stopActivePour();

    if (engine.totalVolumeMl < 1) {
      safeAudio('playClick');
      showToast('摇壶里空空如也，先加入原料吧！', 'warn');
      return;
    }
    if (engine.animMode !== 'idle') {
      showToast('正在调制中，请稍候片刻…', 'info');
      return;
    }

    // Check if drink contains carbonated mixers for witty real-time warning
    var state = engine.getDrinkState();
    var hasCarbonated = false;
    var pKeys = Object.keys(state.pours || {});
    for (var i = 0; i < pKeys.length; i++) {
      var ing = MB.INGREDIENTS && MB.INGREDIENTS[pKeys[i]];
      if (ing && ing.carbonated && state.pours[pKeys[i]] >= 1.5) {
        hasCarbonated = true;
        break;
      }
    }

    var started = engine.triggerShake();
    if (started) {
      lastMixAction = 'shake';
      if (dom.btnShake) {
        dom.btnShake.classList.add('is-busy', 'is-active');
      }
      updateTelemetry(engine.getDrinkState());
      if (hasCarbonated) {
        showToast('⚠ 碳酸气泡进了摇壶，摇壶发出嘶嘶抗议！', 'warn');
      }
    }
  }

  function handleDumpClick() {
    if (!engine || bookOpen || resultOpen) {
      return;
    }
    safeAudio('unlock');
    stopActivePour();
    hideOverflowBanner();
    clearActionBusyStates();
    lastMixAction = null;

    engine.reset(false);
    safeAudio('playClick');
    showToast('已倒掉重来，重新掌控手感！', 'info');
  }

  function recordHistoryEntry(evalResult) {
    var record = {
      orderInstanceId: currentOrderInstanceId,
      recipeId: currentOrder ? currentOrder.recipe.id : '',
      patronId: currentOrder && currentOrder.patron ? currentOrder.patron.id : '',
      score: evalResult.totalScore,
      grade: evalResult.grade,
      stars: evalResult.stars,
      tipAmount: evalResult.tipAmount
    };

    // Prevent double-counting if player retries the exact same guest order
    var replaced = false;
    for (var i = 0; i < history.length; i++) {
      if (history[i].orderInstanceId === currentOrderInstanceId) {
        history[i] = record;
        replaced = true;
        break;
      }
    }
    if (!replaced) {
      history.push(record);
    }
  }

  function handleServeClick() {
    if (!engine || !currentOrder || resultOpen) {
      return;
    }
    safeAudio('unlock');
    stopActivePour();

    // If user clicks Serve mid-stir or mid-shake, cleanly finish animation first
    if (engine.animMode !== 'idle') {
      var remainingSec = Math.max(0.05, (engine.animDuration || 1.6) - (engine.animTime || 0) + 0.05);
      engine.advance(remainingSec, 0.02);
      clearActionBusyStates();
    }

    safeAudio('playServeBell');

    var drinkState = engine.getDrinkState();
    var evalResult = MB.evaluateDrink(currentOrder.recipe, drinkState, currentOrder.patron);
    lastEvaluation = evalResult;

    recordHistoryEntry(evalResult);
    updateReputationHud();
    openResultModal(evalResult, currentOrder.patron, currentOrder.recipe);

    if (resultAudioTimer !== null) {
      clearTimeout(resultAudioTimer);
    }
    resultAudioTimer = setTimeout(function() {
      resultAudioTimer = null;
      safeAudio('playResult', evalResult.grade);
    }, 180);
  }

  // =========================================================================
  // 8. VINTAGE LEATHER RECIPE BOOK MODAL
  // =========================================================================
  function renderBookToc() {
    if (!dom.bookToc || !MB.RECIPES) {
      return;
    }
    var currentRecipeId = currentOrder && currentOrder.recipe ? currentOrder.recipe.id : null;
    var html = '';

    for (var i = 0; i < MB.RECIPES.length; i++) {
      var r = MB.RECIPES[i];
      var isActive = r.id === activeBookRecipeId;
      var isCurrentOrder = r.id === currentRecipeId;
      var classes = 'toc-item' +
        (isActive ? ' is-active' : '') +
        (isCurrentOrder ? ' is-current-order' : '');

      html +=
        '<button type="button" class="' + classes + '" data-recipe-id="' + escapeHtml(r.id) + '">' +
          '<div class="toc-item-top">' +
            '<span class="toc-name">' + escapeHtml(r.nameZh) + '</span>' +
            (isCurrentOrder ? '<span class="toc-badge">当前客单</span>' : '') +
          '</div>' +
          '<span class="toc-en">' + escapeHtml(r.nameEn) + '</span>' +
        '</button>';
    }

    dom.bookToc.innerHTML = html;
  }

  function renderBookDetail(recipeId) {
    if (!dom.bookDetail || !MB.RECIPES_BY_ID) {
      return;
    }
    var recipe = MB.RECIPES_BY_ID[recipeId] || (MB.RECIPES && MB.RECIPES[0]);
    if (!recipe) {
      return;
    }

    var glass = (MB.GLASSES && MB.GLASSES[recipe.glassId]) || { nameZh: recipe.glassId, maxVolumeMl: 300 };
    var iceInfo = (MB.ICE_TYPES && MB.ICE_TYPES[recipe.ice]) || { nameZh: '标准冰' };
    var isShake = recipe.method === 'shake';
    var methodLabel = isShake ? '摇壶摇匀 (Shake)' : '吧勺搅拌 (Stir)';

    // Garnish display summary
    var garnishParts = [];
    if (Array.isArray(recipe.garnishes)) {
      for (var gIdx = 0; gIdx < recipe.garnishes.length; gIdx++) {
        var gObj = MB.GARNISHES && MB.GARNISHES[recipe.garnishes[gIdx]];
        garnishParts.push(gObj ? gObj.nameZh : recipe.garnishes[gIdx]);
      }
    }
    if (recipe.saltRim) {
      garnishParts.push('盐边 (Salt Rim)');
    }
    if (Array.isArray(recipe.optionalGarnishes) && recipe.optionalGarnishes.length > 0) {
      var optNames = [];
      for (var oIdx = 0; oIdx < recipe.optionalGarnishes.length; oIdx++) {
        var oObj = MB.GARNISHES && MB.GARNISHES[recipe.optionalGarnishes[oIdx]];
        optNames.push(oObj ? oObj.nameZh : recipe.optionalGarnishes[oIdx]);
      }
      garnishParts.push('可选：' + optNames.join('、'));
    }
    var garnishSummary = garnishParts.length > 0 ? garnishParts.join(' · ') : '无需杯饰';

    // Total volume for proportion bar
    var totalMl = 0;
    var i;
    for (i = 0; i < recipe.ingredients.length; i++) {
      totalMl += recipe.ingredients[i].amountMl || 0;
    }
    if (totalMl <= 0) {
      totalMl = 1;
    }

    var barSegmentsHtml = '';
    var ingListHtml = '';

    for (i = 0; i < recipe.ingredients.length; i++) {
      var item = recipe.ingredients[i];
      var ing = (MB.INGREDIENTS && MB.INGREDIENTS[item.id]) || {
        id: item.id,
        nameZh: item.id,
        nameEn: item.id,
        colorHex: '#d8b46c'
      };
      var widthPct = Math.max(4, (item.amountMl / totalMl) * 100);
      var isTonic = item.id === 'tonic_water';
      var darkFillIds = {
        cola: true,
        campari: true,
        sweet_vermouth: true,
        bourbon: true,
        angostura_bitters: true
      };
      var darkCls = darkFillIds[item.id] ? ' is-dark-fill' : '';

      barSegmentsHtml +=
        '<div class="proportion-segment' + darkCls + '" style="width:' + widthPct.toFixed(1) + '%;background:' + escapeHtml(ing.colorHex) + ';" ' +
          'title="' + escapeHtml(ing.nameZh + ' ' + item.amountMl + 'ml') + '">' +
          (widthPct >= 18 ? escapeHtml(ing.shortLabel || '') : '') +
        '</div>';

      ingListHtml +=
        '<li class="ingredient-row' + (isTonic ? ' is-tonic-highlight' : '') + '">' +
          '<span class="ingredient-left">' +
            '<span class="ingredient-swatch" style="background:' + escapeHtml(ing.colorHex) + ';"></span>' +
            '<span class="ingredient-name">' + escapeHtml(ing.nameZh) + '</span>' +
            '<span class="ingredient-en">' + escapeHtml(ing.nameEn) + '</span>' +
            (isTonic ? '<span class="toc-badge" style="background:#146848;color:#e6fff4;">含奎宁 · 非苏打水</span>' : '') +
          '</span>' +
          '<span class="ingredient-amount">' + escapeHtml(item.amountMl + ' ml') + '</span>' +
        '</li>';
    }

    dom.bookDetail.innerHTML =
      '<div class="recipe-header">' +
        '<div class="recipe-header-top">' +
          '<div>' +
            '<span class="recipe-title">' + escapeHtml(recipe.nameZh) + '</span>' +
            '<span class="recipe-title-en">' + escapeHtml(recipe.nameEn) + '</span>' +
          '</div>' +
          '<span class="recipe-iba-badge">' + escapeHtml(recipe.ibaCategory || 'IBA Classic') + '</span>' +
        '</div>' +
        '<p class="recipe-subtitle">' + escapeHtml(recipe.subtitle || '') + '</p>' +
        '<div class="recipe-flavor">' + escapeHtml(recipe.flavorProfile || '') + '</div>' +
      '</div>' +

      '<div class="proportion-section">' +
        '<div class="book-section-label">标准配方比例 · 标准杯量 ' + escapeHtml((recipe.targetTotalMl || totalMl) + ' ml') + '</div>' +
        '<div class="proportion-bar" aria-label="原料体积比例条">' + barSegmentsHtml + '</div>' +
      '</div>' +

      '<ul class="ingredient-list">' + ingListHtml + '</ul>' +

      '<div class="recipe-meta-grid">' +
        '<div class="recipe-meta-item">' +
          '<span class="meta-label">推荐杯型 · GLASS</span>' +
          '<span class="meta-value">' + escapeHtml(glass.nameZh + '（' + glass.maxVolumeMl + 'ml）') + '</span>' +
        '</div>' +
        '<div class="recipe-meta-item">' +
          '<span class="meta-label">冰块要求 · ICE</span>' +
          '<span class="meta-value">' + escapeHtml(iceInfo.nameZh) + '</span>' +
        '</div>' +
        '<div class="recipe-meta-item">' +
          '<span class="meta-label">调制手法 · METHOD</span>' +
          '<span class="meta-value">' + escapeHtml(methodLabel) + '</span>' +
        '</div>' +
        '<div class="recipe-meta-item">' +
          '<span class="meta-label">经典杯饰 · GARNISH</span>' +
          '<span class="meta-value">' + escapeHtml(garnishSummary) + '</span>' +
        '</div>' +
      '</div>' +

      '<div class="recipe-story">' +
        '<strong>经典典故：</strong>' + escapeHtml(recipe.originStory || '') +
      '</div>' +

      '<div class="recipe-tip">' +
        '<span class="recipe-tip-title">调酒师手记：</span>' + formatRichText(recipe.bartenderTip || '') +
      '</div>';

    dom.bookDetail.scrollTop = 0;
  }

  function openRecipeBook(recipeId) {
    if (!dom.recipeBookModal) {
      return;
    }
    safeAudio('unlock');
    stopActivePour();

    var targetId = recipeId ||
      (currentOrder && currentOrder.recipe ? currentOrder.recipe.id : null) ||
      (MB.RECIPES && MB.RECIPES[0] ? MB.RECIPES[0].id : null);

    activeBookRecipeId = targetId;
    bookOpen = true;

    renderBookToc();
    renderBookDetail(targetId);

    dom.recipeBookModal.classList.add('is-open');
    dom.recipeBookModal.setAttribute('aria-hidden', 'false');
    safeAudio('playPageFlip');
  }

  function closeRecipeBook(silent) {
    if (!dom.recipeBookModal || !bookOpen) {
      return;
    }
    bookOpen = false;
    dom.recipeBookModal.classList.remove('is-open');
    dom.recipeBookModal.setAttribute('aria-hidden', 'true');
    if (!silent) {
      safeAudio('playClick');
    }
  }

  // =========================================================================
  // 9. RESULT TASTING RECEIPT MODAL
  // =========================================================================
  function renderBreakdownRows(breakdown) {
    if (!breakdown) {
      return '';
    }
    var scoreKeys = ['ingredients', 'ratios', 'technique', 'garnish'];
    var html = '';

    for (var i = 0; i < scoreKeys.length; i++) {
      var key = scoreKeys[i];
      var item = breakdown[key];
      if (!item) {
        continue;
      }
      var pct = item.max > 0 ? Math.max(0, Math.min(100, (item.score / item.max) * 100)) : 0;
      var noteText = Array.isArray(item.notes) ? item.notes.join('；') : '';
      var qualityClass = pct >= 85 ? 'tier-high' : (pct >= 55 ? 'tier-mid' : 'tier-low');

      html +=
        '<div class="breakdown-row ' + qualityClass + '">' +
          '<div class="breakdown-head">' +
            '<span class="breakdown-label">' + escapeHtml(item.label) + '</span>' +
            '<span class="breakdown-val">' + escapeHtml(item.score + ' / ' + item.max) + '</span>' +
          '</div>' +
          '<div class="breakdown-bar">' +
            '<div class="breakdown-bar-fill" style="width:' + pct.toFixed(1) + '%;"></div>' +
          '</div>' +
          (noteText ? '<div class="breakdown-note">' + escapeHtml(noteText) + '</div>' : '') +
        '</div>';
    }

    if (breakdown.overflow) {
      var ov = breakdown.overflow;
      var hasPenalty = ov.penalty > 0;
      var ovVal = hasPenalty ? ('-' + ov.penalty + ' 分') : '0';
      var ovPct = hasPenalty && ov.maxPenalty > 0 ? Math.min(100, (ov.penalty / ov.maxPenalty) * 100) : 0;
      var ovNote = Array.isArray(ov.notes) ? ov.notes.join('；') : '';
      html +=
        '<div class="breakdown-row breakdown-overflow ' + (hasPenalty ? 'is-penalty' : 'is-clean') + '">' +
          '<div class="breakdown-head">' +
            '<span class="breakdown-label">' + escapeHtml(ov.label) + '</span>' +
            '<span class="breakdown-val">' + escapeHtml(ovVal) + '</span>' +
          '</div>' +
          (hasPenalty
            ? '<div class="breakdown-bar"><div class="breakdown-bar-fill" style="width:' + ovPct.toFixed(1) + '%;"></div></div>'
            : '') +
          (ovNote ? '<div class="breakdown-note">' + escapeHtml(ovNote) + '</div>' : '') +
        '</div>';
    }

    return html;
  }

  function renderResultNotes(highlights, critiques) {
    var html = '';
    var i;
    if (Array.isArray(highlights)) {
      for (i = 0; i < highlights.length; i++) {
        html +=
          '<div class="note-positive">' +
            '✦ ' + escapeHtml(highlights[i]) +
          '</div>';
      }
    }
    if (Array.isArray(critiques)) {
      for (i = 0; i < critiques.length; i++) {
        html +=
          '<div class="note-critique">' +
            '▸ ' + escapeHtml(critiques[i]) +
          '</div>';
      }
    }
    if (!html) {
      html = '<div class="note-positive">✦ 风味顺口平衡，深夜吧台的稳妥出品。</div>';
    }
    return html;
  }

  function openResultModal(evalResult, patron) {
    if (!dom.resultModal || !evalResult) {
      return;
    }

    if (dom.resultGrade) {
      dom.resultGrade.textContent = evalResult.grade || 'B';
      dom.resultGrade.classList.remove('grade-S', 'grade-A', 'grade-B', 'grade-C', 'grade-D');
      dom.resultGrade.classList.add('grade-' + (evalResult.grade || 'B'));
    }
    if (dom.resultHeadline) {
      dom.resultHeadline.textContent = evalResult.headline || '';
    }
    if (dom.resultAvatar) {
      var avatarKey = patron ? (patron.avatarKey || patron.id) : '';
      dom.resultAvatar.innerHTML = getSvg('patronAvatar', avatarKey);
    }
    if (dom.resultPatronName) {
      dom.resultPatronName.textContent = patron
        ? (patron.nameZh + (patron.titleZh ? ' · ' + patron.titleZh : ''))
        : '深夜常客';
    }
    if (dom.resultGuestReaction) {
      dom.resultGuestReaction.textContent = evalResult.guestReaction || '';
    }
    if (dom.resultScore) {
      dom.resultScore.textContent = evalResult.totalScore + ' / 100';
    }
    if (dom.resultStars) {
      dom.resultStars.innerHTML = formatStarsHtml(evalResult.stars);
    }
    if (dom.resultTip) {
      dom.resultTip.textContent = '+$' + evalResult.tipAmount;
    }
    if (dom.resultBreakdown) {
      dom.resultBreakdown.innerHTML = renderBreakdownRows(evalResult.breakdown);
    }
    if (dom.resultNotes) {
      dom.resultNotes.innerHTML = renderResultNotes(evalResult.highlights, evalResult.critiques);
    }

    resultOpen = true;
    dom.resultModal.classList.add('is-open');
    dom.resultModal.setAttribute('aria-hidden', 'false');
  }

  function closeResultModal() {
    if (!dom.resultModal || !resultOpen) {
      return;
    }
    resultOpen = false;
    dom.resultModal.classList.remove('is-open');
    dom.resultModal.setAttribute('aria-hidden', 'true');
  }

  function handleRetryOrder() {
    safeAudio('unlock');
    safeAudio('playClick');
    closeResultModal();
    if (currentOrder) {
      // Keep SAME order & orderInstanceId so retries cleanly overwrite rather than double-count
      loadOrder(currentOrder, true, true);
      showToast('已清空酒杯，重新调制「' + currentOrder.recipe.nameZh + '」！', 'info');
    }
  }

  function handleNextGuest() {
    safeAudio('unlock');
    safeAudio('playClick');
    closeResultModal();
    advanceToNextGuest();
  }

  // =========================================================================
  // 10. EVENT BINDING & LIFECYCLE
  // =========================================================================
  function cacheDom() {
    dom = {
      // Header
      statRank: byId('stat-rank'),
      statStars: byId('stat-stars'),
      statTips: byId('stat-tips'),
      statServed: byId('stat-served'),
      btnRecipeBook: byId('btn-recipe-book'),
      btnBgm: byId('btn-bgm'),
      btnMute: byId('btn-mute'),

      // Left column
      patronAvatar: byId('patron-avatar'),
      patronName: byId('patron-name'),
      patronTitle: byId('patron-title'),
      patronMood: byId('patron-mood'),
      patronDialogue: byId('patron-dialogue'),
      orderDrinkName: byId('order-drink-name'),
      orderDrinkEn: byId('order-drink-en'),
      btnOrderRecipeHint: byId('btn-order-recipe-hint'),
      glassSelector: byId('glass-selector'),
      iceSelector: byId('ice-selector'),
      garnishSelector: byId('garnish-selector'),

      // Center column
      barCanvas: byId('bar-canvas'),
      overflowBanner: byId('overflow-banner'),
      overflowBannerText: byId('overflow-banner-text'),
      barToast: byId('bar-toast'),
      volumeReadout: byId('volume-readout'),
      volumeBarFill: byId('volume-bar-fill'),
      mixStatusPill: byId('mix-status-pill'),
      pourChips: byId('pour-chips'),
      btnStir: byId('btn-stir'),
      btnShake: byId('btn-shake'),
      btnDump: byId('btn-dump'),
      btnServe: byId('btn-serve'),

      // Right column
      shelfTop: byId('shelf-top'),
      shelfRail: byId('shelf-rail'),

      // Recipe Book Modal
      recipeBookModal: byId('recipe-book-modal'),
      btnCloseBook: byId('btn-close-book'),
      bookToc: byId('book-toc'),
      bookDetail: byId('book-detail'),

      // Result Modal
      resultModal: byId('result-modal'),
      resultGrade: byId('result-grade'),
      resultHeadline: byId('result-headline'),
      resultAvatar: byId('result-avatar'),
      resultPatronName: byId('result-patron-name'),
      resultGuestReaction: byId('result-guest-reaction'),
      resultScore: byId('result-score'),
      resultStars: byId('result-stars'),
      resultTip: byId('result-tip'),
      resultBreakdown: byId('result-breakdown'),
      resultNotes: byId('result-notes'),
      btnRetryOrder: byId('btn-retry-order'),
      btnNextGuest: byId('btn-next-guest')
    };

    if (dom.barCanvas) {
      dom.stageFrame =
        dom.barCanvas.closest('.stage-frame, .bar-stage, .canvas-stage, .stage-panel') ||
        dom.barCanvas.parentElement;
    }
  }

  function bindGlobalListeners() {
    // Action dock
    if (dom.btnStir) {
      dom.btnStir.addEventListener('click', handleStirClick);
    }
    if (dom.btnShake) {
      dom.btnShake.addEventListener('click', handleShakeClick);
    }
    if (dom.btnDump) {
      dom.btnDump.addEventListener('click', handleDumpClick);
    }
    if (dom.btnServe) {
      dom.btnServe.addEventListener('click', handleServeClick);
    }

    // Header & Recipe Book triggers
    if (dom.btnRecipeBook) {
      dom.btnRecipeBook.addEventListener('click', function() {
        openRecipeBook(currentOrder && currentOrder.recipe ? currentOrder.recipe.id : null);
      });
    }
    if (dom.btnOrderRecipeHint) {
      dom.btnOrderRecipeHint.addEventListener('click', function() {
        openRecipeBook(currentOrder && currentOrder.recipe ? currentOrder.recipe.id : null);
      });
    }

    // Audio toggles
    if (dom.btnMute) {
      dom.btnMute.addEventListener('click', function() {
        safeAudio('unlock');
        if (MB.Audio && typeof MB.Audio.toggleMute === 'function') {
          MB.Audio.toggleMute();
        }
        updateAudioButtons();
        if (MB.Audio && !MB.Audio.muted) {
          safeAudio('playClick');
        }
      });
    }
    if (dom.btnBgm) {
      dom.btnBgm.addEventListener('click', function() {
        safeAudio('unlock');
        var enabled = MB.Audio && typeof MB.Audio.toggleBgm === 'function'
          ? MB.Audio.toggleBgm()
          : false;
        updateAudioButtons();
        safeAudio('playClick');
        showToast(enabled ? '已开启深夜爵士钢琴氛围乐' : '已关闭背景音乐', 'info');
      });
    }

    // Recipe Book Modal navigation & close
    if (dom.bookToc) {
      dom.bookToc.addEventListener('click', function(e) {
        var item = e.target.closest('.toc-item[data-recipe-id]');
        if (!item) {
          return;
        }
        var rid = item.getAttribute('data-recipe-id');
        if (!rid || rid === activeBookRecipeId) {
          return;
        }
        activeBookRecipeId = rid;
        renderBookToc();
        renderBookDetail(rid);
        safeAudio('playPageFlip');
      });
    }
    if (dom.btnCloseBook) {
      dom.btnCloseBook.addEventListener('click', function() {
        closeRecipeBook(false);
      });
    }
    if (dom.recipeBookModal) {
      dom.recipeBookModal.addEventListener('click', function(e) {
        if (e.target === dom.recipeBookModal) {
          closeRecipeBook(false);
        }
      });
    }

    // Result Modal buttons
    if (dom.btnRetryOrder) {
      dom.btnRetryOrder.addEventListener('click', handleRetryOrder);
    }
    if (dom.btnNextGuest) {
      dom.btnNextGuest.addEventListener('click', handleNextGuest);
    }

    // Global safety nets so press-and-hold pouring can NEVER get stuck
    window.addEventListener('pointerup', stopActivePour);
    window.addEventListener('pointercancel', stopActivePour);
    window.addEventListener('blur', stopActivePour);
    document.addEventListener('visibilitychange', function() {
      if (document.hidden) {
        stopActivePour();
      }
    });

    // Escape closes the Recipe Book
    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape' && bookOpen) {
        e.preventDefault();
        closeRecipeBook(false);
      }
    });

    // Unlock WebAudio cleanly on first user gesture anywhere
    var unlockOnce = function() {
      safeAudio('unlock');
    };
    window.addEventListener('pointerdown', unlockOnce, { once: true, passive: true });
    window.addEventListener('keydown', unlockOnce, { once: true, passive: true });
  }

  // =========================================================================
  // 11. PUBLIC CONTROLLER API (MB.App)
  // =========================================================================
  var App = {
    init: function() {
      if (initialized) {
        return true;
      }
      var canvas = byId('bar-canvas');
      if (!canvas || typeof MB.BarEngine !== 'function') {
        return false;
      }

      initialized = true;
      cacheDom();
      hydrateStaticIcons();

      engine = new MB.BarEngine(dom.barCanvas, {
        onStateChange: handleEngineStateChange,
        onOverflow: handleEngineOverflow,
        onActionComplete: handleEngineActionComplete,
        onSound: handleEngineSound
      });

      renderGlassSelector();
      renderIceSelector();
      renderGarnishSelector();
      renderBottleShelves();
      bindGlobalListeners();
      updateAudioButtons();

      // Initialize order queue & load first patron
      orderQueue = typeof MB.createOrderQueue === 'function' ? MB.createOrderQueue(24) : [];
      currentOrderIdx = 0;
      history = [];
      lastEvaluation = null;

      updateReputationHud();

      if (orderQueue.length > 0) {
        loadOrder(orderQueue[0], true, false);
      } else if (MB.RECIPES && MB.RECIPES.length > 0 && typeof MB.buildOrder === 'function') {
        loadOrder(MB.buildOrder(null, MB.RECIPES[0]), true, false);
      }

      engine.start();
      return true;
    },

    getState: function() {
      return {
        currentOrder: currentOrder,
        history: history.slice(),
        reputation: computeCurrentReputation(),
        drinkState: engine ? engine.getDrinkState() : null,
        lastEvaluation: lastEvaluation,
        bookOpen: bookOpen,
        resultOpen: resultOpen
      };
    },

    getEngine: function() {
      return engine;
    },

    selectOrderByRecipeId: function(recipeId) {
      if (!MB.RECIPES_BY_ID || !MB.RECIPES_BY_ID[recipeId]) {
        return null;
      }
      var recipe = MB.RECIPES_BY_ID[recipeId];
      var matchedPatron = null;
      if (Array.isArray(MB.PATRONS)) {
        for (var i = 0; i < MB.PATRONS.length; i++) {
          if (MB.PATRONS[i].favoriteRecipeId === recipeId) {
            matchedPatron = MB.PATRONS[i];
            break;
          }
        }
      }
      var order = typeof MB.buildOrder === 'function'
        ? MB.buildOrder(matchedPatron, recipe)
        : { patron: matchedPatron || (MB.PATRONS && MB.PATRONS[0]), recipe: recipe, dialogue: '' };

      closeResultModal();
      loadOrder(order, true, false);
      return currentOrder;
    },

    openRecipeBook: function(recipeId) {
      openRecipeBook(recipeId);
    },

    closeRecipeBook: function() {
      closeRecipeBook(false);
    }
  };

  MB.App = App;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function() {
        App.init();
      });
    } else {
      App.init();
    }
  }
})(window.MB = window.MB || {});
