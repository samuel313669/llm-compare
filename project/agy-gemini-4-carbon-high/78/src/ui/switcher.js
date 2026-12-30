/**
 * Compact, non-intrusive Viewpoint Switcher built with native Popover + Focusgroup menu
 * patterns and progressive fallbacks (hidden completely during `window.videoExport`).
 */
export function createViewpointSwitcher(viewpointCtrl) {
  const root = document.getElementById('vp-switcher');
  const prevBtn = document.getElementById('vp-prev');
  const nextBtn = document.getElementById('vp-next');
  const trigger = document.getElementById('vp-trigger');
  const triggerLabel = document.getElementById('vp-current-label');
  const popover = document.getElementById('vp-menu');
  const radioGroup = document.getElementById('vp-radio-group');

  const viewpoints = viewpointCtrl.viewpoints;
  const enterOnOpen = new WeakSet();
  let pointerDownOnTrigger = false;

  // Populate menuitemradio buttons for all 16 viewpoints
  const itemButtons = viewpoints.map((vp, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'menuitemradio');
    btn.setAttribute('aria-checked', idx === 0 ? 'true' : 'false');
    btn.dataset.vpIndex = String(idx);

    const nameSpan = document.createElement('span');
    nameSpan.className = 'vp-item-name';
    nameSpan.textContent = vp.name;

    const hintSpan = document.createElement('span');
    hintSpan.className = 'hint';
    hintSpan.setAttribute('aria-hidden', 'true');
    hintSpan.textContent = String(idx + 1).padStart(2, '0');

    btn.append(nameSpan, hintSpan);
    radioGroup.appendChild(btn);
    return btn;
  });

  function isMenuOpen() {
    if (typeof popover.matches === 'function') {
      try {
        if (popover.matches(':popover-open')) return true;
      } catch {
        // Fallback if :popover-open is unsupported
      }
    }
    return popover.classList.contains('is-fallback-open');
  }

  function openMenu() {
    if (typeof popover.showPopover === 'function') {
      if (!isMenuOpen()) popover.showPopover();
    } else {
      popover.classList.add('is-fallback-open');
      syncMenuOpenState(true);
    }
  }

  function closeMenu() {
    if (typeof popover.hidePopover === 'function') {
      if (isMenuOpen()) popover.hidePopover();
    } else {
      popover.classList.remove('is-fallback-open');
      syncMenuOpenState(false);
    }
  }

  function positionFallbackAnchor() {
    if (CSS.supports && CSS.supports('position-area', 'block-end')) {
      return;
    }
    const rect = trigger.getBoundingClientRect();
    const menuRect = popover.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = rect.left;
    let top = rect.bottom + 8;
    if (top + menuRect.height > vh - 12 && rect.top - menuRect.height - 8 > 12) {
      top = rect.top - menuRect.height - 8;
    }
    if (left + menuRect.width > vw - 12) {
      left = Math.max(12, vw - menuRect.width - 12);
    }
    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  }

  function syncMenuOpenState(open) {
    trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      positionFallbackAnchor();
      if (enterOnOpen.has(popover)) {
        enterOnOpen.delete(popover);
        const activeIdx = viewpointCtrl.getCurrentIndex();
        const targetBtn = itemButtons[activeIdx] || itemButtons[0];
        targetBtn?.focus({ preventScroll: true });
      }
    } else {
      enterOnOpen.delete(popover);
    }
  }

  // Fallback for browsers without native commandfor="vp-menu" command="toggle-popover"
  if (!('commandForElement' in HTMLButtonElement.prototype)) {
    trigger.addEventListener('click', () => {
      if (isMenuOpen()) closeMenu();
      else openMenu();
    });
  }

  trigger.addEventListener('pointerdown', () => {
    pointerDownOnTrigger = true;
  });

  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      pointerDownOnTrigger = false;
      enterOnOpen.add(popover);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      pointerDownOnTrigger = false;
      enterOnOpen.add(popover);
      if (!isMenuOpen()) {
        trigger.click();
      } else {
        const activeIdx = viewpointCtrl.getCurrentIndex();
        (itemButtons[activeIdx] || itemButtons[0])?.focus({ preventScroll: true });
      }
    }
  });

  popover.addEventListener('toggle', (e) => {
    const open = e.newState === 'open';
    if (open && !pointerDownOnTrigger) {
      // Keyboard-triggered open enters the menu
    }
    pointerDownOnTrigger = false;
    syncMenuOpenState(open);
  });

  // Fallback for focusgroup="menu nomemory" when browser lacks native focusgroup
  const focusGroupEl = popover.querySelector('[focusgroup~="menu"]');
  if (focusGroupEl && !('focusGroup' in HTMLElement.prototype)) {
    focusGroupEl.setAttribute('role', 'menu');
    focusGroupEl.addEventListener(
      'keydown',
      (event) => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        const items = itemButtons.filter((b) => !b.disabled);
        const current = items.indexOf(document.activeElement);
        if (current < 0) return;
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
            ? items.length - 1
            : (current + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
        event.preventDefault();
        event.stopImmediatePropagation();
        items[next].focus({ preventScroll: true });
      },
      true
    );
  }

  // Hover follows focus cleanly inside open menu
  radioGroup.addEventListener('pointermove', (e) => {
    const btn = e.target.closest('button[role="menuitemradio"]');
    if (btn && document.activeElement !== btn) {
      btn.focus({ preventScroll: true });
    }
  });

  // Escape & Tab handling inside menu
  popover.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeMenu();
      trigger.focus({ preventScroll: true });
    } else if (e.key === 'Tab') {
      closeMenu();
    }
  });

  // Outside focus dismiss
  document.addEventListener('focusin', (e) => {
    if (isMenuOpen() && !root.contains(e.target)) {
      closeMenu();
    }
  });

  // Item selection
  radioGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('button[role="menuitemradio"]');
    if (!btn) return;
    const idx = Number(btn.dataset.vpIndex);
    viewpointCtrl.selectViewpoint(idx);
    closeMenu();
  });

  prevBtn.addEventListener('click', () => {
    viewpointCtrl.stepViewpoint(-1);
  });

  nextBtn.addEventListener('click', () => {
    viewpointCtrl.stepViewpoint(1);
  });

  // Global keyboard viewpoint switching ([ / ] or ArrowLeft / ArrowRight / 1..9,0 when menu is closed)
  window.addEventListener('keydown', (e) => {
    if (root.hidden || isMenuOpen()) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.key === '[' || e.key === 'ArrowLeft') {
      e.preventDefault();
      viewpointCtrl.stepViewpoint(-1);
    } else if (e.key === ']' || e.key === 'ArrowRight') {
      e.preventDefault();
      viewpointCtrl.stepViewpoint(1);
    } else if (e.key >= '1' && e.key <= '9') {
      const idx = Number(e.key) - 1;
      if (idx < viewpoints.length) {
        viewpointCtrl.selectViewpoint(idx);
      }
    } else if (e.key === '0') {
      viewpointCtrl.selectViewpoint(9);
    }
  });

  function updateActiveViewpoint(vp, idx) {
    triggerLabel.textContent = vp.name;
    itemButtons.forEach((btn, i) => {
      btn.setAttribute('aria-checked', i === idx ? 'true' : 'false');
    });
  }

  function setExportMode(isExporting) {
    if (isExporting) {
      closeMenu();
      root.hidden = true;
    } else {
      root.hidden = false;
    }
  }

  // Sync initial label & checkmark
  updateActiveViewpoint(viewpointCtrl.getCurrentViewpoint(), viewpointCtrl.getCurrentIndex());

  return {
    updateActiveViewpoint,
    setExportMode,
  };
}
