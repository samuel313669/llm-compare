/* 观景点切换入口：小巧的和纸风折叠菜单 + 键盘左右切换 */
export function initUI({ viewpoints, onSelect, getActiveId }) {
  const toggle = document.getElementById('vp-toggle');
  const panel = document.getElementById('vp-panel');
  const list = document.getElementById('vp-list');
  const ui = document.getElementById('viewpoint-ui');

  const buttons = new Map();
  viewpoints.forEach((vp) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'vp-item';
    b.dataset.id = vp.id;
    b.setAttribute('role', 'option');
    b.textContent = vp.name;
    b.addEventListener('click', () => {
      onSelect(vp.id);
      closePanel();
    });
    list.appendChild(b);
    buttons.set(vp.id, b);
  });

  function openPanel() {
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    const active = buttons.get(getActiveId());
    if (active) active.scrollIntoView({ block: 'nearest' });
  }
  function closePanel() {
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
  }
  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    if (panel.hidden) openPanel(); else closePanel();
  });
  document.addEventListener('click', (e) => {
    if (!panel.hidden && !panel.contains(e.target) && e.target !== toggle) closePanel();
  });
  document.addEventListener('keydown', (e) => {
    if (document.body.classList.contains('export-mode')) return;
    const idx = viewpoints.findIndex((v) => v.id === getActiveId());
    if (e.key === 'ArrowRight' || e.key === ']') {
      const next = viewpoints[(idx + 1 + viewpoints.length) % viewpoints.length];
      onSelect(next.id);
    } else if (e.key === 'ArrowLeft' || e.key === '[') {
      const prev = viewpoints[(idx - 1 + viewpoints.length) % viewpoints.length];
      onSelect(prev.id);
    } else if (e.key === 'Escape') {
      closePanel();
    }
  });

  function setActive(id) {
    buttons.forEach((b, key) => {
      const on = key === id;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  return { setActive, openPanel, closePanel, element: ui };
}