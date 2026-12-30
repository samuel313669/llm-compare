(function () {
  'use strict';

  const BAR = window.MIDNIGHT_BAR;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  class MidnightBarApp {
    constructor() {
      this.canvas = document.getElementById('bar-canvas');
      this.canvasWrap = document.getElementById('canvas-wrap');
      this.hudEl = document.getElementById('hud-bar');
      this.guestEl = document.getElementById('guest-panel');
      this.shelfEl = document.getElementById('shelf-panel');
      this.glassSelEl = document.getElementById('glass-selector');
      this.iceGroupEl = document.getElementById('ice-group');
      this.garnishGroupEl = document.getElementById('garnish-group');
      this.pourReadoutEl = document.getElementById('pour-readout');
      this.bookOverlay = document.getElementById('book-overlay');
      this.resultOverlay = document.getElementById('result-overlay');
      this.introOverlay = document.getElementById('intro-overlay');
      this.toastEl = document.getElementById('toast');

      this.physics = new BAR.BarPhysics('highball');
      this.renderer = new BAR.BarRenderer(this.canvas, this.physics);
      this.audio = new BAR.BarAudio();
      this.hud = new BAR.HUD(this.hudEl, this.toastEl);
      this.guestPanel = new BAR.GuestPanel(this.guestEl);
      this.recipeBook = new BAR.RecipeBook(this.bookOverlay, {
        onFlip: () => this.audio.playPageFlip(),
        onClose: () => this.audio.playClick(),
      });

      this.phase = 'INTRO'; // INTRO | PLAYING | RESULT | SHIFT_END
      this.shift = 1;
      this.shiftSize = 5;
      this.endless = false;
      this.queue = [];
      this.guestIndex = 0;
      this.totalServedGlobal = 0;
      this.servedCount = 0;
      this.totalStars = 0;
      this.totalTips = 0;
      this.shiftTips = 0;
      this.perfectCount = 0;
      this.shiftHistory = [];

      this.currentEntry = null;
      this.currentRecipe = null;
      this._activePointerBottleBtn = null;
      this._activePointerId = null;
      this._lastFrameTs = 0;
      this._readoutAccum = 0;

      this._bindPhysicsEvents();
      this._renderStaticControls();
      this._renderShelf();
      this._bindGlobalEvents();
      this._handleResize();

      // Preload first guest visually behind intro card for instant warmth
      this.queue = BAR.buildShiftQueue(this.shiftSize, this.shift);
      this._loadCurrentGuest(false);
      this._renderHUD();

      // Expose read-only debug handle for testing
      window.MIDNIGHT_APP = this;

      this._lastFrameTs = performance.now();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _bindPhysicsEvents() {
      this.physics.onEvent = (type, payload) => {
        if (type === 'pourStart') {
          this.audio.unlock();
          this.audio.startPour(payload.ingredient);
        } else if (type === 'pourStop') {
          this.audio.stopPour();
        } else if (type === 'ice') {
          this.audio.unlock();
          this.audio.playIce(payload.iceType);
        } else if (type === 'garnish') {
          this.audio.unlock();
          this.audio.playGarnish();
        } else if (type === 'salt') {
          this.audio.unlock();
          this.audio.playSaltRim();
        } else if (type === 'glass') {
          this.audio.unlock();
          this.audio.playGlassSwitch();
        } else if (type === 'stir') {
          this.audio.unlock();
          this.audio.playStir();
        } else if (type === 'shake') {
          this.audio.unlock();
          this.audio.playShake();
        } else if (type === 'shakeDone') {
          this.hud.showToast('摇匀冰镇完成！酒体已充分融合', 'success');
          this._syncToolStates();
        } else if (type === 'stirDone') {
          this.hud.showToast('搅拌完成，香气匀融透亮', 'success');
          this._syncToolStates();
        } else if (type === 'overflow') {
          this.audio.playOverflow();
        }
      };
    }

    _renderHUD() {
      this.hud.render({
        shift: this.shift,
        guestIndex: this.guestIndex,
        shiftTotal: this.shiftSize,
        totalServedGlobal: this.totalServedGlobal,
        servedCount: this.servedCount,
        totalStars: this.totalStars,
        totalTips: this.totalTips,
        sfxEnabled: this.audio.enabled,
        bgmEnabled: this.audio.bgmEnabled,
        endless: this.endless,
      });

      const bookBtn = this.hudEl.querySelector('#btn-open-book');
      const sfxBtn = this.hudEl.querySelector('#btn-toggle-sfx');
      const bgmBtn = this.hudEl.querySelector('#btn-toggle-bgm');

      if (bookBtn) {
        bookBtn.addEventListener('click', () => {
          this.audio.unlock();
          this.audio.playPageFlip();
          this.recipeBook.open(this.currentRecipe ? this.currentRecipe.id : undefined);
        });
      }
      if (sfxBtn) {
        sfxBtn.addEventListener('click', () => {
          this.audio.unlock();
          this.audio.setEnabled(!this.audio.enabled);
          this._renderHUD();
          this.hud.showToast(this.audio.enabled ? '音效已开启' : '音效已静音');
        });
      }
      if (bgmBtn) {
        bgmBtn.addEventListener('click', () => {
          this.audio.unlock();
          const on = this.audio.toggleBgm();
          this._renderHUD();
          this.hud.showToast(on ? '♪ 午夜爵士氛围音已开启' : '爵士氛围音已关闭');
        });
      }
    }

    _renderStaticControls() {
      // Glass selector pills
      this.glassSelEl.innerHTML = Object.values(BAR.GLASS_TYPES)
        .map((g) => `
          <button type="button" class="glass-btn" data-glass="${esc(g.id)}" title="${esc(g.description)}">
            ${esc(g.name)} <span class="glass-cap">${g.maxCapacity}ml</span>
          </button>
        `)
        .join('');

      this.glassSelEl.querySelectorAll('.glass-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (this.phase !== 'PLAYING') return;
          if (this.physics.stirAnim.active || this.physics.shakeAnim.active) return;
          const gid = btn.getAttribute('data-glass');
          this.physics.setGlass(gid);
          this._syncToolStates();
          this._updateReadouts();
        });
      });

      // Ice buttons
      this.iceGroupEl.innerHTML = Object.values(BAR.ICE_TYPES)
        .map((ice) => `
          <button type="button" class="ice-btn" data-ice="${esc(ice.id)}">
            ${esc(ice.name.replace('老式大冰球/方冰', '大冰块').replace('标准冰块', '标准冰'))}
          </button>
        `)
        .join('');

      this.iceGroupEl.querySelectorAll('.ice-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (this.phase !== 'PLAYING') return;
          const iid = btn.getAttribute('data-ice');
          if (this.physics.setIce(iid)) {
            this._syncToolStates();
            this._updateReadouts();
          }
        });
      });

      // Garnish & salt rim buttons
      this.garnishGroupEl.innerHTML = Object.values(BAR.GARNISH_TYPES)
        .map((gar) => `
          <button type="button" class="garnish-btn ${gar.isRim ? 'is-rim' : ''}" data-garnish="${esc(gar.id)}">
            <span class="g-dot" style="background:${esc(gar.color)}"></span>${esc(gar.name)}
          </button>
        `)
        .join('');

      this.garnishGroupEl.querySelectorAll('.garnish-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (this.phase !== 'PLAYING') return;
          const gid = btn.getAttribute('data-garnish');
          this.physics.toggleGarnish(gid);
          this._syncToolStates();
          this._updateReadouts();
        });
      });

      // Action buttons
      document.getElementById('btn-stir').addEventListener('click', () => this.doStir());
      document.getElementById('btn-shake').addEventListener('click', () => this.doShake());
      document.getElementById('btn-dump').addEventListener('click', () => this.doDump());
      document.getElementById('btn-serve').addEventListener('click', () => this.doServe());
    }

    _renderShelf() {
      const renderGroup = (title, items) => `
        <div class="shelf-group">
          <div class="shelf-title">${esc(title)}</div>
          <div class="bottle-grid ${items.length === 8 ? 'grid-spirits' : 'grid-mixers'}">
            ${items.map((ing) => {
              const extraClass = ing.id === 'tonicWater' ? 'is-tonic' : (ing.id === 'sodaWater' ? 'is-soda' : '');
              return `
                <button type="button" class="bottle-btn ${extraClass}" data-ing="${esc(ing.id)}" title="${esc(ing.name)} · ${esc(ing.note)}">
                  <span class="bottle-ml-badge" data-badge="${esc(ing.id)}"></span>
                  <span class="bottle-visual">
                    <span class="bottle-cap" style="background:${esc(ing.labelAccent)}"></span>
                    <span class="bottle-neck" style="background:${esc(ing.bottleColor)}"></span>
                    <span class="bottle-body" style="background:${esc(ing.bottleColor)}">
                      <span class="bottle-label" style="background:${esc(ing.labelBg)};border-color:${esc(ing.labelAccent)}">
                        <span class="bottle-short" style="color:${esc(ing.labelAccent)}">${esc(ing.shortName)}</span>
                      </span>
                    </span>
                  </span>
                  <span class="bottle-name">${esc(ing.shortName)}</span>
                  <span class="bottle-tag">${esc(ing.tag)}</span>
                </button>
              `;
            }).join('')}
          </div>
          <div class="shelf-plank" aria-hidden="true"></div>
        </div>
      `;

      this.shelfEl.innerHTML =
        `<div class="shelf-hint">✦ 长按酒瓶连续倒酒，松手即停</div>` +
        renderGroup('上层 · 烈酒与利口酒', BAR.SPIRITS_SHELF) +
        renderGroup('下层 · 果汁糖浆与气泡水', BAR.MIXERS_SHELF);

      this.shelfEl.querySelectorAll('.bottle-btn').forEach((btn) => {
        btn.addEventListener('pointerdown', (e) => {
          if (this.phase !== 'PLAYING' || this.recipeBook.isOpen()) return;
          if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
          e.preventDefault();
          const ingId = btn.getAttribute('data-ing');
          this._stopActivePour();
          if (this.physics.startPour(ingId)) {
            this._activePointerBottleBtn = btn;
            this._activePointerId = e.pointerId;
            btn.classList.add('pouring');
            try { btn.setPointerCapture(e.pointerId); } catch (_) {}
          }
        });

        const endHandler = () => {
          if (this._activePointerBottleBtn === btn) {
            this._stopActivePour();
          }
        };
        btn.addEventListener('pointerup', endHandler);
        btn.addEventListener('pointercancel', endHandler);
        btn.addEventListener('lostpointercapture', endHandler);
      });
    }

    _stopActivePour() {
      if (this._activePointerBottleBtn) {
        this._activePointerBottleBtn.classList.remove('pouring');
        this._activePointerBottleBtn = null;
        this._activePointerId = null;
      }
      this.physics.stopPour();
    }

    _bindGlobalEvents() {
      document.getElementById('btn-start-game').addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playClick();
        this.introOverlay.classList.add('hidden');
        this.phase = 'PLAYING';
        this._handleResize();
        this.hud.showToast('营业开始！可随时翻阅右上角皮革配方手册', 'success');
      });

      window.addEventListener('pointerup', () => this._stopActivePour());
      window.addEventListener('blur', () => this._stopActivePour());

      window.addEventListener('resize', () => this._handleResize());

      window.addEventListener('keydown', (e) => {
        if (this.phase !== 'PLAYING') return;
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        const key = e.key.toLowerCase();
        if (key === 'b') {
          e.preventDefault();
          if (this.recipeBook.isOpen()) this.recipeBook.close();
          else {
            this.audio.unlock();
            this.audio.playPageFlip();
            this.recipeBook.open(this.currentRecipe ? this.currentRecipe.id : undefined);
          }
        } else if (!this.recipeBook.isOpen()) {
          if (key === 's') this.doStir();
          else if (key === 'k') this.doShake();
          else if (key === 'r') this.doDump();
          else if (key === 'enter') this.doServe();
        }
      });
    }

    _handleResize() {
      if (!this.canvasWrap) return;
      const rect = this.canvasWrap.getBoundingClientRect();
      const w = Math.max(260, Math.round(rect.width));
      const h = Math.max(260, Math.round(rect.height));
      this.renderer.resize(w, h);
    }

    _loadCurrentGuest(announce) {
      if (this.endless) {
        const prevId = this.currentRecipe ? this.currentRecipe.id : null;
        this.currentEntry = BAR.pickRandomOrder(prevId);
      } else {
        this.currentEntry = this.queue[this.guestIndex];
      }
      this.currentRecipe = BAR.getRecipe(this.currentEntry.order.recipeId);
      // Automatically place a fresh standard glass for the requested drink (players can still switch glasses manually!)
      this.physics.reset(this.currentRecipe.glass);
      this.guestPanel.setOrder(this.currentEntry.guest, this.currentEntry.order, this.currentRecipe);
      this._syncToolStates();
      this._updateReadouts();
      this._renderHUD();
      if (announce) {
        this.hud.showToast(`新客人「${this.currentEntry.guest.name}」点了「${this.currentRecipe.name}」`);
      }
    }

    _syncToolStates() {
      // Glass buttons
      this.glassSelEl.querySelectorAll('.glass-btn').forEach((btn) => {
        const gid = btn.getAttribute('data-glass');
        btn.classList.toggle('active', gid === this.physics.glassType);
        btn.classList.toggle('recommended', this.currentRecipe && gid === this.currentRecipe.glass);
      });
      // Ice buttons
      this.iceGroupEl.querySelectorAll('.ice-btn').forEach((btn) => {
        const iid = btn.getAttribute('data-ice');
        btn.classList.toggle('active', iid === this.physics.iceType);
      });
      // Garnish buttons
      this.garnishGroupEl.querySelectorAll('.garnish-btn').forEach((btn) => {
        const gid = btn.getAttribute('data-garnish');
        btn.classList.toggle('active', this.physics.garnishes.includes(gid));
      });
    }

    _updateReadouts() {
      const cur = Math.round(this.physics.totalLiquid);
      const cap = this.physics.maxCapacity;
      const glassName = BAR.GLASS_TYPES[this.physics.glassType].name;
      if (this.pourReadoutEl) {
        this.pourReadoutEl.textContent = `${glassName} · ${cur} / ${cap} ml`;
        this.pourReadoutEl.classList.toggle('is-full', cur >= cap - 1);
      }
      this.guestPanel.updateMixReadout(this.physics);

      // Update per-bottle poured badges
      this.shelfEl.querySelectorAll('[data-badge]').forEach((badge) => {
        const id = badge.getAttribute('data-badge');
        const v = Math.round(this.physics.volumes[id] || 0);
        if (v > 0) {
          badge.textContent = `${v}ml`;
          badge.classList.add('show');
        } else {
          badge.textContent = '';
          badge.classList.remove('show');
        }
      });
    }

    doStir() {
      if (this.phase !== 'PLAYING') return;
      if (this.physics.totalLiquid < 2) {
        this.hud.showToast('杯子里还没有酒液，先倒酒再搅拌吧！', 'warning');
        return;
      }
      if (this.physics.startStir()) {
        this.hud.showToast('吧勺轻柔搅拌中…');
      }
    }

    doShake() {
      if (this.phase !== 'PLAYING') return;
      if (this.physics.totalLiquid < 2) {
        this.hud.showToast('杯子里还没有酒液，先倒酒再摇匀吧！', 'warning');
        return;
      }
      const shouldStrain = Boolean(this.currentRecipe && this.currentRecipe.strainOnShake && this.physics.glassType === 'coupe');
      if (this.physics.startShake(shouldStrain)) {
        this.hud.showToast(shouldStrain ? '摇壶摇匀冰镇并滤冰中…' : '摇壶大力摇匀中…');
      }
    }

    doDump() {
      if (this.phase !== 'PLAYING') return;
      this._stopActivePour();
      this.audio.unlock();
      this.audio.playDump();
      this.physics.reset(this.physics.glassType);
      this._syncToolStates();
      this._updateReadouts();
      this.hud.showToast('已倒掉重调，请重新倾倒');
    }

    doServe() {
      if (this.phase !== 'PLAYING') return;
      if (this.physics.stirAnim.active || this.physics.shakeAnim.active) {
        this.hud.showToast('还在调制中，稍等动作完成再呈上吧');
        return;
      }
      this._stopActivePour();
      this.audio.unlock();

      const scoreState = this.physics.getScoringState();
      const result = BAR.evaluateDrink(scoreState, this.currentRecipe, this.currentEntry.order.override);

      this.audio.playServe(result.stars);
      this.phase = 'RESULT';

      BAR.renderResultModal(this.resultOverlay, result, this.currentEntry.guest, this.currentRecipe, {
        onRetry: () => {
          this.audio.playClick();
          this.resultOverlay.classList.add('hidden');
          this.physics.reset(this.currentRecipe.glass);
          this._syncToolStates();
          this._updateReadouts();
          this.phase = 'PLAYING';
        },
        onNext: () => {
          this.audio.playClick();
          this.resultOverlay.classList.add('hidden');
          this._recordAndAdvance(result);
        },
        onOpenBook: (recipeId) => {
          this.audio.playPageFlip();
          this.recipeBook.open(recipeId);
        },
      });
    }

    _recordAndAdvance(result) {
      this.servedCount += 1;
      this.totalServedGlobal += 1;
      this.totalStars += result.stars;
      this.totalTips += result.tip;
      this.shiftTips += result.tip;
      if (result.isPerfect) this.perfectCount += 1;

      this.shiftHistory.push({
        recipeName: this.currentRecipe.name,
        guestName: this.currentEntry.guest.name,
        stars: result.stars,
        score: result.totalScore,
        tip: result.tip,
      });

      if (!this.endless && this.guestIndex + 1 >= this.shiftSize) {
        this.phase = 'SHIFT_END';
        BAR.renderShiftModal(this.resultOverlay, {
          shift: this.shift,
          shiftTips: this.shiftTips,
          servedCount: this.shiftHistory.length,
          totalStars: this.shiftHistory.reduce((s, h) => s + h.stars, 0),
          perfectCount: this.perfectCount,
          history: this.shiftHistory,
        }, {
          onEndless: () => {
            this.audio.playClick();
            this.resultOverlay.classList.add('hidden');
            this.endless = true;
            this.phase = 'PLAYING';
            this._loadCurrentGuest(true);
          },
          onNextShift: () => {
            this.audio.playClick();
            this.resultOverlay.classList.add('hidden');
            this.shift += 1;
            this.guestIndex = 0;
            this.shiftTips = 0;
            this.perfectCount = 0;
            this.shiftHistory = [];
            this.queue = BAR.buildShiftQueue(this.shiftSize, this.shift);
            this.phase = 'PLAYING';
            this._loadCurrentGuest(true);
          },
        });
        this._renderHUD();
        return;
      }

      if (!this.endless) {
        this.guestIndex += 1;
      }
      this.phase = 'PLAYING';
      this._loadCurrentGuest(true);
    }

    _loop(ts) {
      const dt = Math.min(0.05, Math.max(0.001, (ts - this._lastFrameTs) / 1000));
      this._lastFrameTs = ts;

      this.physics.step(dt, this.renderer.cssWidth, this.renderer.cssHeight);
      this.renderer.render();

      if (this.physics.activePour) {
        this.audio.updatePour(this.physics.visualFillMl / this.physics.maxCapacity);
      }

      this._readoutAccum += dt;
      if (this._readoutAccum >= 0.08) {
        this._readoutAccum = 0;
        if (this.phase === 'PLAYING' || this.physics.activePour || this.physics.stirAnim.active || this.physics.shakeAnim.active) {
          this._updateReadouts();
        }
      }

      requestAnimationFrame((nextTs) => this._loop(nextTs));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new MidnightBarApp();
  });
})();
