/**
 * Compact, unobtrusive viewpoint switcher using the native Popover API
 * with safe fallback and full keyboard navigation (←/→, [/], 1-9, 0).
 */
export function initViewpointUI(cameraController) {
  const triggerBtn = document.getElementById('vp-trigger');
  const prevBtn = document.getElementById('vp-prev');
  const nextBtn = document.getElementById('vp-next');
  const indexEl = document.getElementById('vp-index');
  const nameEl = document.getElementById('vp-current-name');
  const popoverEl = document.getElementById('vp-popover');
  const gridEl = document.getElementById('vp-grid');

  const supportsPopover = Object.hasOwn(HTMLElement.prototype, 'popover');
  const buttons = [];

  // Fallback toggle if browser lacks native Popover API
  if (!supportsPopover && triggerBtn && popoverEl) {
    triggerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      popoverEl.classList.toggle(':popover-open');
    });
    document.addEventListener('click', (e) => {
      if (!popoverEl.contains(e.target) && e.target !== triggerBtn) {
        popoverEl.classList.remove(':popover-open');
      }
    });
  }

  function closePopover() {
    if (!popoverEl) return;
    if (supportsPopover && popoverEl.matches(':popover-open')) {
      popoverEl.hidePopover();
    } else {
      popoverEl.classList.remove(':popover-open');
    }
  }

  // Populate all 16 viewpoint buttons
  cameraController.viewpoints.forEach((vp, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vp-item';
    btn.dataset.index = String(idx);

    const numSpan = document.createElement('span');
    numSpan.className = 'vp-item-num';
    numSpan.textContent = String(idx + 1).padStart(2, '0');

    const labelSpan = document.createElement('span');
    labelSpan.className = 'vp-item-label';
    labelSpan.textContent = vp.name;

    btn.append(numSpan, labelSpan);
    btn.addEventListener('click', () => {
      cameraController.flyTo(idx);
      closePopover();
    });
    gridEl.appendChild(btn);
    buttons.push(btn);
  });

  // Step buttons
  prevBtn.addEventListener('click', () => {
    cameraController.flyTo(cameraController.getCurrentIndex() - 1);
  });
  nextBtn.addEventListener('click', () => {
    cameraController.flyTo(cameraController.getCurrentIndex() + 1);
  });

  // Sync UI on viewpoint change
  cameraController.onChange((idx, vp) => {
    indexEl.textContent = String(idx + 1).padStart(2, '0');
    nameEl.textContent = vp.name;
    buttons.forEach((b, i) => {
      if (i === idx) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
  });

  // Keyboard shortcuts (ignored during export mode)
  window.addEventListener('keydown', (e) => {
    if (document.body.classList.contains('export-mode')) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.key === 'ArrowRight' || e.key === ']') {
      e.preventDefault();
      cameraController.flyTo(cameraController.getCurrentIndex() + 1);
    } else if (e.key === 'ArrowLeft' || e.key === '[') {
      e.preventDefault();
      cameraController.flyTo(cameraController.getCurrentIndex() - 1);
    } else if (e.key >= '1' && e.key <= '9') {
      const idx = Number(e.key) - 1;
      if (idx < cameraController.viewpoints.length) {
        cameraController.flyTo(idx);
        closePopover();
      }
    } else if (e.key === '0') {
      cameraController.flyTo(9);
      closePopover();
    }
  });
}
