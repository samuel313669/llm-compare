/* ============================================================
   左侧组件库：11 种企业级控件，点击添加或拖拽至画布
   ============================================================ */
function paletteItemMatches(type, query) {
  if (!query) return true;
  const m = FIELD_META[type];
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return m.name.toLowerCase().includes(q) || m.desc.toLowerCase().includes(q) || type.toLowerCase().includes(q) || m.keyPrefix.toLowerCase().includes(q);
}

function renderPalette() {
  const el = $('#palette');
  if (!el) return;
  const q = state.paletteQuery;
  const groupsHtml = TYPE_GROUPS.map((group) => {
    const items = FIELD_TYPES.filter((t) => FIELD_META[t].group === group.id && paletteItemMatches(t, q));
    if (!items.length) return '';
    return `<div class="palette-group" data-group="${group.id}">
      <div class="palette-group-head"><span>${group.name}</span><small>${group.hint}</small></div>
      <div class="palette-list">
        ${items.map((t) => {
          const m = FIELD_META[t];
          return `<div class="palette-item" data-palette-type="${t}" draggable="true" role="button" tabindex="0" title="点击添加，或拖拽至画布任意位置">
            <span class="palette-ico tone-${m.tone}">${icon(m.icon, 18)}</span>
            <span class="palette-main"><b>${m.name}${m.badge ? `<em class="palette-badge">${m.badge}</em>` : ''}</b><small>${m.desc}</small></span>
            <span class="palette-grip" aria-hidden="true">${icon('grip', 14)}</span>
            <span class="palette-add" aria-hidden="true">${icon('plus', 14)}</span>
          </div>`;
        }).join('')}
      </div>
    </div>`;
  }).join('');

  el.innerHTML = `
    <div class="palette-head">
      <div class="palette-head-title"><b>组件库</b><small>点击添加 · 拖拽到画布</small></div>
      <span class="palette-count">${FIELD_TYPES.length} 种</span>
    </div>
    <div class="palette-search">
      <span class="palette-search-ico">${icon('search', 14)}</span>
      <input id="paletteSearch" type="text" placeholder="搜索组件，如：金额 / 子表" value="${esc(q)}" autocomplete="off" aria-label="搜索组件">
      <button class="palette-search-clear${q ? '' : ' is-hidden'}" id="paletteSearchClear" data-action="palette-clear-search" title="清空搜索">${icon('x', 13)}</button>
    </div>
    <div class="palette-body" id="paletteBody">
      ${groupsHtml}
      <div class="palette-empty${groupsHtml ? ' is-hidden' : ''}" id="paletteEmpty">${icon('search', 22)}<span>没有匹配「${esc(q)}」的组件</span></div>
    </div>
    <div class="palette-foot">
      <div class="palette-tip">${icon('sparkles', 14)}<span>拖拽组件到画布或点击即可添加；选中字段卡片后按 <kbd>Del</kbd> 可快速删除，<kbd>Ctrl</kbd>+<kbd>Z</kbd> 撤销。</span></div>
    </div>
  `;
  const input = $('#paletteSearch', el);
  if (input) {
    input.addEventListener('input', () => applyPaletteFilter(input.value));
  }
}

function applyPaletteFilter(value) {
  state.paletteQuery = value;
  const query = value.trim().toLowerCase();
  const body = $('#paletteBody');
  if (!body) return;
  let anyVisible = false;
  $$('.palette-group', body).forEach((g) => {
    let visibleCount = 0;
    $$('.palette-item', g).forEach((it) => {
      const hit = paletteItemMatches(it.dataset.paletteType, query);
      it.style.display = hit ? '' : 'none';
      if (hit) visibleCount += 1;
    });
    g.style.display = visibleCount ? '' : 'none';
    if (visibleCount) anyVisible = true;
  });
  const empty = $('#paletteEmpty', body);
  if (empty) {
    empty.classList.toggle('is-hidden', anyVisible);
    const span = empty.querySelector('span');
    if (span) span.textContent = `没有匹配「${value.trim()}」的组件`;
  }
  const clearBtn = $('#paletteSearchClear');
  if (clearBtn) clearBtn.classList.toggle('is-hidden', !value);
}