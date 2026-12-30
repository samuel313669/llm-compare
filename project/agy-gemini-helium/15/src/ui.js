// HUD, hotbar, pointer-lock overlay, buttons, and toast notifications.

function createUI(options = {}) {
  const {
    textures,
    onPlay,
    onToggleDayLock,
    onResetWorld,
    onSelectHotbar,
  } = options;

  const fpsEl = document.getElementById('hud-fps');
  const coordsEl = document.getElementById('hud-coords');
  const timeEl = document.getElementById('hud-time');
  const flyEl = document.getElementById('hud-fly');
  const btnDayLockEl = document.getElementById('btn-day-lock');
  const btnResetEl = document.getElementById('btn-reset');
  const hotbarEl = document.getElementById('hotbar');
  const hotbarLabelEl = document.getElementById('hotbar-label');
  const crosshairEl = document.getElementById('crosshair');
  const overlayEl = document.getElementById('overlay');
  const playBtnEl = document.getElementById('play-btn');
  const toastEl = document.getElementById('toast');

  const listeners = [];
  const slots = [];
  let toastTimer = null;
  let lastFpsText = '';
  let lastCoordsText = '';
  let disposed = false;

  function addListener(target, type, handler) {
    if (!target) return;
    target.addEventListener(type, handler);
    listeners.push({ target, type, handler });
  }

  function cloneIconElement(icon) {
    if (!icon) return null;
    if (
      typeof icon.getContext === 'function' &&
      typeof icon.width === 'number' &&
      typeof icon.height === 'number'
    ) {
      const copy = document.createElement('canvas');
      copy.width = icon.width;
      copy.height = icon.height;
      const ctx = copy.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(icon, 0, 0);
      }
      copy.setAttribute('aria-hidden', 'true');
      return copy;
    }
    if (typeof icon.cloneNode === 'function') {
      const copy = icon.cloneNode(true);
      if (typeof copy.setAttribute === 'function') {
        copy.setAttribute('aria-hidden', 'true');
      }
      return copy;
    }
    return null;
  }

  function buildHotbar() {
    if (!hotbarEl) return;
    hotbarEl.textContent = '';
    slots.length = 0;

    const iconMap = textures && textures.blockIcons ? textures.blockIcons : null;

    for (let i = 0; i < HOTBAR_BLOCKS.length; i++) {
      const blockId = HOTBAR_BLOCKS[i];
      const def = BLOCK_DEFS[blockId];
      const blockName = def ? def.name : '';
      const keyLabel = i === 9 ? '0' : String(i + 1);

      const slot = document.createElement('div');
      slot.className = 'hotbar-slot';
      slot.setAttribute('role', 'button');
      slot.setAttribute('aria-label', `${keyLabel}: ${blockName}`);
      slot.setAttribute('aria-pressed', 'false');
      slot.dataset.index = String(i);
      slot.dataset.blockId = String(blockId);
      if (blockName) {
        slot.title = `${blockName} (${keyLabel})`;
      }

      const numEl = document.createElement('span');
      numEl.className = 'slot-num';
      numEl.textContent = keyLabel;
      numEl.setAttribute('aria-hidden', 'true');
      slot.appendChild(numEl);

      const iconEl = iconMap ? cloneIconElement(iconMap[blockId]) : null;
      if (iconEl) {
        slot.appendChild(iconEl);
      }

      const handleSlotClick = (e) => {
        e.stopPropagation();
        if (typeof onSelectHotbar === 'function') {
          onSelectHotbar(i);
        }
      };
      addListener(slot, 'click', handleSlotClick);

      hotbarEl.appendChild(slot);
      slots.push(slot);
    }
  }

  function bindControls() {
    if (playBtnEl) {
      addListener(playBtnEl, 'click', (e) => {
        e.stopPropagation();
        if (typeof onPlay === 'function') {
          onPlay();
        }
      });
    }

    if (overlayEl) {
      addListener(overlayEl, 'click', (e) => {
        if (e.target === overlayEl && typeof onPlay === 'function') {
          onPlay();
        }
      });
    }

    if (btnDayLockEl) {
      addListener(btnDayLockEl, 'click', (e) => {
        e.stopPropagation();
        if (typeof onToggleDayLock === 'function') {
          onToggleDayLock();
        }
      });
    }

    if (btnResetEl) {
      addListener(btnResetEl, 'click', (e) => {
        e.stopPropagation();
        if (typeof onResetWorld === 'function') {
          onResetWorld();
        }
      });
    }
  }

  function setActive(active) {
    const isActive = Boolean(active);
    if (overlayEl) {
      overlayEl.classList.toggle('hidden', isActive);
    }
    if (crosshairEl) {
      crosshairEl.classList.toggle('hidden', !isActive);
    }
  }

  function setHotbarSelection(idx, blockId) {
    for (let i = 0; i < slots.length; i++) {
      const selected = i === idx;
      slots[i].classList.toggle('selected', selected);
      slots[i].setAttribute('aria-pressed', selected ? 'true' : 'false');
    }

    const resolvedId = blockId !== undefined ? blockId : HOTBAR_BLOCKS[idx];
    const def = BLOCK_DEFS[resolvedId];
    if (hotbarLabelEl && def) {
      hotbarLabelEl.textContent = def.name;
    }
  }

  function setFlight(flying) {
    if (!flyEl) return;
    const isFlying = Boolean(flying);
    flyEl.style.display = isFlying ? '' : 'none';
    flyEl.classList.toggle('active-fly', isFlying);
  }

  function setDayStatus({ label, locked } = {}) {
    const isLocked = Boolean(locked);
    const baseLabel = typeof label === 'string' && label.length > 0 ? label : '白天';

    if (timeEl) {
      timeEl.textContent =
        isLocked && !baseLabel.includes('已锁定') ? `${baseLabel} · 已锁定` : baseLabel;
      timeEl.classList.toggle('active-day', isLocked);
    }

    if (btnDayLockEl) {
      btnDayLockEl.classList.toggle('is-active', isLocked);
      btnDayLockEl.textContent = isLocked ? '解除白天锁定 (T)' : '锁定白天 (T)';
      btnDayLockEl.setAttribute('aria-pressed', isLocked ? 'true' : 'false');
    }
  }

  function updateMetrics({ fps, x, y, z } = {}) {
    if (fpsEl && typeof fps === 'number' && Number.isFinite(fps)) {
      const fpsText = `FPS: ${Math.round(fps)}`;
      if (fpsText !== lastFpsText) {
        fpsEl.textContent = fpsText;
        lastFpsText = fpsText;
      }
    }

    if (
      coordsEl &&
      typeof x === 'number' &&
      Number.isFinite(x) &&
      typeof y === 'number' &&
      Number.isFinite(y) &&
      typeof z === 'number' &&
      Number.isFinite(z)
    ) {
      const coordsText = `XYZ: ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`;
      if (coordsText !== lastCoordsText) {
        coordsEl.textContent = coordsText;
        lastCoordsText = coordsText;
      }
    }
  }

  function showToast(msg, durationMs = 1800) {
    if (!toastEl || disposed) return;
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }

    toastEl.textContent = String(msg);
    toastEl.classList.add('show');

    const timeout = typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs > 0
      ? durationMs
      : 1800;

    toastTimer = setTimeout(() => {
      toastTimer = null;
      if (toastEl) {
        toastEl.classList.remove('show');
      }
    }, timeout);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;

    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (toastEl) {
      toastEl.classList.remove('show');
    }

    for (let i = 0; i < listeners.length; i++) {
      const { target, type, handler } = listeners[i];
      target.removeEventListener(type, handler);
    }
    listeners.length = 0;

    if (hotbarEl) {
      hotbarEl.textContent = '';
    }
    slots.length = 0;
  }

  buildHotbar();
  bindControls();

  return {
    setActive,
    setHotbarSelection,
    setFlight,
    setDayStatus,
    updateMetrics,
    showToast,
    dispose,
  };
}
