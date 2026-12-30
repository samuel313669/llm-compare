// Compact viewpoint switcher: a small pill dock at the bottom; expands into a 4-column list.
export function createSwitcher({ root, viewpoints, onSelect }) {
  const dock = document.createElement('div');
  dock.className = 'vp-dock';

  const panel = document.createElement('div');
  panel.className = 'vp-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', '观景点');
  panel.innerHTML = `
    <div class="vp-panel-head">
      <span>观 景 点</span>
      <span class="hint">← →  切换胜景</span>
    </div>
    <div class="vp-grid"></div>
  `;
  const grid = panel.querySelector('.vp-grid');
  const buttons = [];
  viewpoints.forEach((vp, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'vp-item';
    b.dataset.id = vp.id;
    b.dataset.index = String(i);
    b.innerHTML = `<span class="num">${String(i + 1).padStart(2, '0')}</span><span class="name">${vp.name}</span>`;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      onSelect(i);
      setOpen(false);
    });
    grid.appendChild(b);
    buttons.push(b);
  });

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'vp-toggle';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.innerHTML = `
    <span class="vp-star"></span>
    <span class="vp-label">观景点</span>
    <span class="vp-count">01 / ${String(viewpoints.length).padStart(2, '0')}</span>
    <span class="vp-chevron"></span>
  `;
  const countEl = toggle.querySelector('.vp-count');

  dock.appendChild(panel);
  dock.appendChild(toggle);
  root.appendChild(dock);

  let open = false;
  function setOpen(v) {
    open = v;
    dock.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(!open);
  });
  // click outside closes the panel
  window.addEventListener('pointerdown', (e) => {
    if (open && !dock.contains(e.target)) setOpen(false);
  });

  function setActive(idx) {
    buttons.forEach((b, i) => b.classList.toggle('active', i === idx));
    countEl.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(viewpoints.length).padStart(2, '0')}`;
  }
  setActive(0);

  return { dock, panel, toggle, buttons, setOpen, setActive, isOpen: () => open };
}