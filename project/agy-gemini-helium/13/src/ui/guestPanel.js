(function (global) {
  'use strict';

  const BAR = global.MIDNIGHT_BAR;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  class GuestPanel {
    constructor(containerEl) {
      this.el = containerEl;
      this.currentGuest = null;
      this.currentOrder = null;
      this.currentRecipe = null;
      this.showHint = true;
    }

    setOrder(guest, order, recipe) {
      this.currentGuest = guest;
      this.currentOrder = order;
      this.currentRecipe = recipe;
      this.render();
    }

    updateMixReadout(physics) {
      const listEl = this.el.querySelector('#mix-list');
      const totalEl = this.el.querySelector('#mix-total');
      const iceEl = this.el.querySelector('#mix-ice');
      const garEl = this.el.querySelector('#mix-garnish');
      const methodEl = this.el.querySelector('#mix-method');
      if (!listEl || !physics) return;

      const entries = Object.keys(physics.volumes).filter((k) => physics.volumes[k] >= 0.5);
      if (entries.length === 0) {
        listEl.innerHTML = `<div class="mix-empty">杯中空空如也 · 长按右侧酒瓶倾倒</div>`;
      } else {
        listEl.innerHTML = entries
          .map((id) => {
            const ing = BAR.INGREDIENTS[id];
            const ml = Math.round(physics.volumes[id]);
            const pct = Math.min(100, Math.round((ml / physics.maxCapacity) * 100));
            return `
              <div class="mix-row">
                <span class="mix-swatch" style="background:${esc(ing ? ing.labelAccent : '#999')}"></span>
                <span class="mix-name">${esc(ing ? ing.shortName : id)}</span>
                <div class="mix-bar-track"><div class="mix-bar-fill" style="width:${pct}%;background:${esc(ing ? ing.labelAccent : '#c99')}"></div></div>
                <span class="mix-ml">${ml}ml</span>
              </div>
            `;
          })
          .join('');
      }

      if (totalEl) {
        const cap = physics.maxCapacity;
        const cur = Math.round(physics.totalLiquid);
        totalEl.textContent = `${cur} / ${cap} ml`;
        totalEl.classList.toggle('is-full', cur >= cap - 1);
      }

      if (iceEl) {
        const iceName = physics.iceType !== 'none'
          ? BAR.ICE_TYPES[physics.iceType].name
          : (physics.wasChilledWithIce ? '已冰镇滤冰' : '无冰');
        iceEl.textContent = iceName;
      }

      if (garEl) {
        garEl.textContent = physics.garnishes.length > 0
          ? physics.garnishes.map((g) => BAR.GARNISH_TYPES[g].name).join('、')
          : '无';
      }

      if (methodEl) {
        if (physics.lastMethod === 'shake') methodEl.textContent = `已摇匀 ×${physics.shakeCount}`;
        else if (physics.lastMethod === 'stir') methodEl.textContent = `已搅拌 ×${physics.stirCount}`;
        else methodEl.textContent = '未调和';
      }
    }

    render() {
      if (!this.currentGuest || !this.currentOrder || !this.currentRecipe) {
        this.el.innerHTML = '';
        return;
      }
      const g = this.currentGuest;
      const o = this.currentOrder;
      const r = this.currentRecipe;
      const diffStars = '★'.repeat(r.difficulty) + '☆'.repeat(3 - r.difficulty);
      const isSpecialOverride = Boolean(o.override && o.override.preferMethod);

      this.el.innerHTML = `
        <div class="guest-card">
          <div class="guest-header">
            <div class="guest-avatar">${BAR.renderGuestAvatarSVG(g)}</div>
            <div class="guest-meta">
              <div class="guest-name">${esc(g.name)}</div>
              <div class="guest-title">${esc(g.title)}</div>
              <div class="order-badge">
                <span class="order-drink">${esc(r.name)}</span>
                <span class="order-en">${esc(r.enName)}</span>
              </div>
              <div class="order-diff" title="调酒难度">${diffStars} · ${esc(r.classification.split('（')[0])}</div>
            </div>
          </div>

          <div class="dialogue-bubble ${isSpecialOverride ? 'is-special' : ''}">
            <p>“${esc(o.greeting)}”</p>
            ${isSpecialOverride ? `<span class="special-tag">特殊要求</span>` : ''}
          </div>

          <div class="guest-hint">
            <span class="hint-icon">✦</span>
            <span>${esc(o.hint)}</span>
          </div>
        </div>

        <div class="current-mix-card">
          <div class="mix-card-head">
            <span>当前杯中计量</span>
            <span id="mix-total" class="mix-total">0 / 300 ml</span>
          </div>
          <div id="mix-list" class="mix-list">
            <div class="mix-empty">杯中空空如也 · 长按右侧酒瓶倾倒</div>
          </div>
          <div class="mix-meta-row">
            <div><span class="meta-k">冰块：</span><strong id="mix-ice">无冰</strong></div>
            <div><span class="meta-k">技法：</span><strong id="mix-method">未调和</strong></div>
          </div>
          <div class="mix-meta-row mix-meta-single">
            <div><span class="meta-k">装饰：</span><strong id="mix-garnish">无</strong></div>
          </div>
        </div>
      `;
    }
  }

  BAR.GuestPanel = GuestPanel;
})(typeof window !== 'undefined' ? window : globalThis);
