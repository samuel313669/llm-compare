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

  class HUD {
    constructor(hudEl, toastEl) {
      this.hudEl = hudEl;
      this.toastEl = toastEl;
      this._toastTimer = null;
    }

    render(state) {
      const avgStars = state.servedCount > 0
        ? (state.totalStars / state.servedCount).toFixed(1)
        : '—';
      const shiftLabel = state.endless
        ? `加时局 · 第 ${state.totalServedGlobal + 1} 位`
        : `第 ${state.shift} 夜 · ${Math.min(state.guestIndex + 1, state.shiftTotal)}/${state.shiftTotal}`;

      this.hudEl.innerHTML = `
        <div class="hud-brand">
          <div class="brand-emblem" aria-hidden="true">
            <svg viewBox="0 0 28 28" width="24" height="24" fill="none">
              <path d="M5 6H23L14 16V23M9 23H19" stroke="#f5cb78" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M9 10H19" stroke="#e0a94f" stroke-width="1.6" stroke-linecap="round"/>
              <circle cx="17.5" cy="9" r="1.6" fill="#5ec4d4"/>
            </svg>
          </div>
          <div class="brand-text">
            <div class="brand-title">深夜酒吧 · 调酒大师</div>
            <div class="brand-sub">MIDNIGHT BARTENDER</div>
          </div>
        </div>

        <div class="hud-stats">
          <div class="stat-pill" title="营业班次">
            <span class="stat-label">夜班</span>
            <span class="stat-val" id="hud-shift">${esc(shiftLabel)}</span>
          </div>
          <div class="stat-pill" title="平均星级口碑">
            <span class="stat-label">口碑</span>
            <span class="stat-val stat-stars" id="hud-stars">★ ${esc(avgStars)}</span>
          </div>
          <div class="stat-pill stat-tips" title="累计小费">
            <span class="stat-label">小费</span>
            <span class="stat-val" id="hud-tips">$${state.totalTips}</span>
          </div>
        </div>

        <div class="hud-actions">
          <button type="button" class="hud-btn btn-book" id="btn-open-book" title="翻阅复古皮革配方手册 (快捷键 B)">
            <span>📖</span><span>配方手册</span>
          </button>
          <button type="button" class="hud-btn btn-sound ${state.sfxEnabled ? 'is-on' : ''}" id="btn-toggle-sfx" title="音效开关">
            <span>${state.sfxEnabled ? '🔊' : '🔇'}</span><span class="hide-xs">音效</span>
          </button>
          <button type="button" class="hud-btn btn-bgm ${state.bgmEnabled ? 'is-on' : ''}" id="btn-toggle-bgm" title="午夜爵士氛围音">
            <span>♪</span><span class="hide-xs">爵士</span>
          </button>
        </div>
      `;
    }

    showToast(message, type) {
      if (!this.toastEl) return;
      clearTimeout(this._toastTimer);
      this.toastEl.textContent = message;
      this.toastEl.className = `toast show ${type || ''}`.trim();
      this._toastTimer = setTimeout(() => {
        this.toastEl.classList.remove('show');
      }, type === 'warning' ? 2800 : 2100);
    }
  }

  function renderResultModal(overlayEl, result, guest, recipe, handlers) {
    const starsHtml = [1, 2, 3, 4, 5]
      .map((n) => `<span class="res-star ${n <= result.stars ? 'lit' : ''}" style="animation-delay:${(n - 1) * 90}ms">★</span>`)
      .join('');

    const breakdownHtml = result.breakdown
      .map((item) => {
        if (item.isPenalty) {
          return `
            <div class="breakdown-row is-penalty">
              <span class="bd-label">${esc(item.label)}</span>
              <div class="breakdown-bar"><div class="breakdown-fill penalty" style="width:${Math.min(100, Math.abs(item.score) * 4.5)}%"></div></div>
              <span class="bd-score">${item.score}</span>
            </div>
          `;
        }
        const pct = item.max > 0 ? Math.round((item.score / item.max) * 100) : 0;
        return `
          <div class="breakdown-row">
            <span class="bd-label">${esc(item.label)}</span>
            <div class="breakdown-bar"><div class="breakdown-fill" style="width:${pct}%"></div></div>
            <span class="bd-score">${item.score}/${item.max}</span>
          </div>
        `;
      })
      .join('');

    const commentsHtml = result.comments
      .map((c) => `<li>${esc(c)}</li>`)
      .join('');

    overlayEl.innerHTML = `
      <div class="result-card ${result.isFatalSwap ? 'is-fatal' : ''} ${result.isPerfect ? 'is-perfect' : ''}" role="dialog" aria-modal="true" aria-label="调酒评分结果">
        <div class="result-top">
          <div class="result-avatar">${BAR.renderGuestAvatarSVG(guest)}</div>
          <div class="result-headline">
            <div class="result-eyebrow">${esc(guest.name)} 品尝了你的「${esc(recipe.name)}」</div>
            <div class="result-grade">${esc(result.grade)}</div>
            <div class="result-stars">${starsHtml}</div>
          </div>
          <div class="result-score-box">
            <div class="result-score-num">${result.totalScore}</div>
            <div class="result-score-sub">/ 100</div>
          </div>
        </div>

        <blockquote class="result-summary">${esc(result.summary)}</blockquote>

        <div class="result-tip-row">
          <div class="result-tip-badge">本杯小费 <strong>+$${result.tip}</strong></div>
          <button type="button" class="btn-inline-book" id="res-check-book">📖 查看标准配方</button>
        </div>

        <div class="result-breakdown">${breakdownHtml}</div>

        <ul class="result-comments">${commentsHtml}</ul>

        <div class="result-actions">
          <button type="button" class="btn-secondary" id="res-retry">再调一次</button>
          <button type="button" class="btn-primary" id="res-next">下一位客人 →</button>
        </div>
      </div>
    `;

    overlayEl.classList.remove('hidden');

    const retryBtn = overlayEl.querySelector('#res-retry');
    const nextBtn = overlayEl.querySelector('#res-next');
    const bookBtn = overlayEl.querySelector('#res-check-book');

    if (retryBtn) retryBtn.addEventListener('click', () => handlers.onRetry && handlers.onRetry());
    if (nextBtn) nextBtn.addEventListener('click', () => handlers.onNext && handlers.onNext());
    if (bookBtn) bookBtn.addEventListener('click', () => handlers.onOpenBook && handlers.onOpenBook(recipe.id));
  }

  function renderShiftModal(overlayEl, stats, handlers) {
    const avgStars = stats.servedCount > 0 ? (stats.totalStars / stats.servedCount).toFixed(1) : '0.0';
    const historyHtml = stats.history
      .map((h) => `
        <div class="shift-row">
          <span class="shift-drink">${esc(h.recipeName)}</span>
          <span class="shift-guest">${esc(h.guestName)}</span>
          <span class="shift-stars">${'★'.repeat(h.stars)}${'☆'.repeat(5 - h.stars)}</span>
          <span class="shift-score">${h.score}分</span>
          <span class="shift-tip">+$${h.tip}</span>
        </div>
      `)
      .join('');

    overlayEl.innerHTML = `
      <div class="shift-card" role="dialog" aria-modal="true" aria-label="夜班结算">
        <div class="shift-eyebrow">打烊时刻 · SHIFT COMPLETE</div>
        <h2 class="shift-title">第 ${stats.shift} 夜营业总结</h2>
        <div class="shift-stats-grid">
          <div class="shift-stat">
            <div class="shift-stat-val">$${stats.shiftTips}</div>
            <div class="shift-stat-k">本夜小费</div>
          </div>
          <div class="shift-stat">
            <div class="shift-stat-val">★ ${avgStars}</div>
            <div class="shift-stat-k">口碑均分</div>
          </div>
          <div class="shift-stat">
            <div class="shift-stat-val">${stats.perfectCount} 杯</div>
            <div class="shift-stat-k">满分传奇</div>
          </div>
        </div>
        <div class="shift-history-list">${historyHtml}</div>
        <div class="result-actions">
          <button type="button" class="btn-secondary" id="shift-endless">继续加时营业</button>
          <button type="button" class="btn-primary" id="shift-next-night">开启下一夜 →</button>
        </div>
      </div>
    `;
    overlayEl.classList.remove('hidden');
    overlayEl.querySelector('#shift-endless').addEventListener('click', () => handlers.onEndless && handlers.onEndless());
    overlayEl.querySelector('#shift-next-night').addEventListener('click', () => handlers.onNextShift && handlers.onNextShift());
  }

  BAR.HUD = HUD;
  BAR.renderResultModal = renderResultModal;
  BAR.renderShiftModal = renderShiftModal;
})(typeof window !== 'undefined' ? window : globalThis);
