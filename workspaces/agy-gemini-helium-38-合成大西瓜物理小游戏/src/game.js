/* Main game controller connecting physics, hand-drawn renderer, audio, effects, input & persistence. */
(function (global) {
  'use strict';

  const C = global.SuikaConfig;
  const { PhysicsWorld } = global.SuikaPhysics;
  const R = global.SuikaRenderer;
  const { SoundEngine } = global.SuikaAudio;
  const { EffectsManager } = global.SuikaEffects;

  const STORAGE_BEST_KEY = 'suika_merge_best_score_v1';
  const STORAGE_MUTED_KEY = 'suika_merge_muted_v1';

  // Small transparent render padding around the logical playfield so stems, pineapple crowns,
  // golden watermelon aura, and danger rings never clip against the canvas edge.
  const PAD_X = 8;
  const PAD_TOP = 18;
  const PAD_BOTTOM = 8;
  const CANVAS_LOGICAL_W = C.BOX_WIDTH + PAD_X * 2;
  const CANVAS_LOGICAL_H = C.BOX_HEIGHT + PAD_TOP + PAD_BOTTOM;

  function safeStorageGet(key) {
    try {
      return global.localStorage ? global.localStorage.getItem(key) : null;
    } catch (_) {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      if (global.localStorage) global.localStorage.setItem(key, String(val));
    } catch (_) {
      // Ignore storage quota or private browsing errors
    }
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function hashSeed(id) {
    const x = Math.sin(id * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  class SuikaGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.nextCanvas = document.getElementById('nextCanvas');
      this.brandIcon = document.getElementById('brandIcon');
      this.achievementCanvas = document.getElementById('achievementCanvas');

      this.scoreEl = document.getElementById('scoreValue');
      this.bestEl = document.getElementById('bestValue');
      this.comboPillEl = document.getElementById('comboPill');
      this.comboTextEl = document.getElementById('comboText');
      this.soundBtn = document.getElementById('soundBtn');
      this.soundOnIcon = document.getElementById('soundOnIcon');
      this.soundOffIcon = document.getElementById('soundOffIcon');
      this.soundLabel = document.getElementById('soundLabel');
      this.restartBtn = document.getElementById('restartBtn');
      this.currentFruitNameEl = document.getElementById('currentFruitName');
      this.nextFruitNameEl = document.getElementById('nextFruitName');
      this.nextFruitLevelEl = document.getElementById('nextFruitLevel');
      this.dangerBannerEl = document.getElementById('dangerBanner');
      this.dangerCountdownEl = document.getElementById('dangerCountdown');
      this.cooldownTrackEl = document.getElementById('cooldownTrack');
      this.cooldownBarEl = document.getElementById('cooldownBar');
      this.evoListEl = document.getElementById('evolutionList');
      this.highestBadgeEl = document.getElementById('highestBadge');

      this.modalEl = document.getElementById('gameOverModal');
      this.newRecordBadgeEl = document.getElementById('newRecordBadge');
      this.achFruitNameEl = document.getElementById('achFruitName');
      this.achFruitLevelEl = document.getElementById('achFruitLevel');
      this.finalScoreEl = document.getElementById('finalScore');
      this.finalBestEl = document.getElementById('finalBest');
      this.finalMergesEl = document.getElementById('finalMerges');
      this.finalComboEl = document.getElementById('finalCombo');
      this.slamSummaryEl = document.getElementById('slamSummary');
      this.finalSlamsEl = document.getElementById('finalSlams');
      this.modalRestartBtn = document.getElementById('modalRestartBtn');

      this.world = new PhysicsWorld();
      this.audio = new SoundEngine();
      this.effects = new EffectsManager();

      this.bestScore = Math.max(0, parseInt(safeStorageGet(STORAGE_BEST_KEY) || '0', 10) || 0);
      const savedMuted = safeStorageGet(STORAGE_MUTED_KEY) === '1';
      this.audio.setMuted(savedMuted);

      this.evoItemEls = new Map();
      this.bodyMeta = new Map(); // per-body blink/expression/glow visual state

      this.score = 0;
      this.mergeCount = 0;
      this.grandSlamCount = 0;
      this.combo = 0;
      this.maxCombo = 1;
      this.comboTimer = 0;
      this.highestLevel = 1;
      this.unlockedLevels = new Set();
      this.currentLevel = 1;
      this.nextLevel = 2;
      this.aimX = C.BOX_WIDTH * 0.5;
      this.targetAimX = C.BOX_WIDTH * 0.5;
      this.cooldown = 0;
      this.spawnPop = 1;
      this.isGameOver = false;
      this.newRecord = false;
      this.time = 0;
      this.lastFrameTs = null;
      this.rafId = null;

      this.activePointerId = null;
      this.keysHeld = { left: false, right: false };

      this._buildStaticArtwork();
      this._buildEvolutionList();
      this._syncSoundUI();
      this._setupCanvasResolution();
      this._bindEvents();
      this.resetGame();
      this._startLoop();
    }

    _buildStaticArtwork() {
      if (this.brandIcon) {
        R.renderFruitIcon(this.brandIcon, 11, { size: 42, expression: 'happy', time: 1.4 });
      }
    }

    _buildEvolutionList() {
      if (!this.evoListEl) return;
      this.evoListEl.innerHTML = '';
      this.evoItemEls.clear();

      for (const def of C.FRUITS) {
        const li = document.createElement('li');
        li.className = 'evo-item' + (def.level === 11 ? ' full-span' : '');
        li.dataset.level = String(def.level);

        const wrap = document.createElement('div');
        wrap.className = 'evo-icon-wrap';
        const iconCanvas = document.createElement('canvas');
        iconCanvas.className = 'evo-icon-canvas';
        const sz = def.level === 11 ? 40 : 32;
        iconCanvas.width = sz;
        iconCanvas.height = sz;
        R.renderFruitIcon(iconCanvas, def.level, {
          size: sz,
          expression: def.level === 11 ? 'happy' : 'normal',
          time: 1.2,
        });
        wrap.appendChild(iconCanvas);

        const meta = document.createElement('div');
        meta.className = 'evo-meta';
        const lvl = document.createElement('span');
        lvl.className = 'evo-lvl';
        lvl.textContent = `Lv.${def.level}`;
        const name = document.createElement('span');
        name.className = 'evo-name';
        name.textContent = def.level === 11 ? '终极无敌大西瓜' : def.name;
        meta.appendChild(lvl);
        meta.appendChild(name);

        const check = document.createElement('span');
        check.className = 'evo-check';
        check.textContent = '✓';
        check.setAttribute('aria-hidden', 'true');

        li.appendChild(wrap);
        li.appendChild(meta);
        li.appendChild(check);
        this.evoListEl.appendChild(li);
        this.evoItemEls.set(def.level, li);
      }
    }

    _setupCanvasResolution() {
      const dpr = clamp(global.devicePixelRatio || 1, 1, 3);
      const pw = Math.round(CANVAS_LOGICAL_W * dpr);
      const ph = Math.round(CANVAS_LOGICAL_H * dpr);
      if (this.canvas.width !== pw || this.canvas.height !== ph) {
        this.canvas.width = pw;
        this.canvas.height = ph;
      }
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.dpr = dpr;
    }

    _clientToPlayfieldX(clientX) {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width) return C.BOX_WIDTH * 0.5;
      const canvasX = (clientX - rect.left) * (CANVAS_LOGICAL_W / rect.width);
      return canvasX - PAD_X;
    }

    _bindEvents() {
      this._onResize = () => this._setupCanvasResolution();
      global.addEventListener('resize', this._onResize);

      // Pointer events cover mouse & touch cleanly without double-firing click
      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        this.audio.unlock();
        if (this.isGameOver) return;
        this.activePointerId = e.pointerId;
        if (this.canvas.setPointerCapture) {
          try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
        }
        const x = this.world.clampDropX(this.currentLevel, this._clientToPlayfieldX(e.clientX));
        this.targetAimX = x;
        this.aimX = x;
      });

      this.canvas.addEventListener('pointermove', (e) => {
        if (this.isGameOver) return;
        if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
        const x = this.world.clampDropX(this.currentLevel, this._clientToPlayfieldX(e.clientX));
        this.targetAimX = x;
        if (e.pointerType !== 'mouse') {
          this.aimX = x;
        }
      });

      const handlePointerRelease = (e) => {
        if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
        const hadPointer = this.activePointerId !== null;
        this.activePointerId = null;
        if (this.canvas.releasePointerCapture) {
          try { this.canvas.releasePointerCapture(e.pointerId); } catch (_) {}
        }
        if (hadPointer && !this.isGameOver) {
          const x = this.world.clampDropX(this.currentLevel, this._clientToPlayfieldX(e.clientX));
          this.targetAimX = x;
          this.aimX = x;
          this.tryDrop();
        }
      };

      this.canvas.addEventListener('pointerup', handlePointerRelease);
      this.canvas.addEventListener('pointercancel', () => {
        this.activePointerId = null;
      });

      // Keyboard controls for accessibility & desktop comfort
      global.addEventListener('keydown', (e) => {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          this.keysHeld.left = true;
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          this.keysHeld.right = true;
        } else if (e.code === 'Space' || e.code === 'Enter') {
          if (this.isGameOver) {
            if (document.activeElement !== this.modalRestartBtn) {
              e.preventDefault();
              this.resetGame();
            }
            return;
          }
          if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
          e.preventDefault();
          this.audio.unlock();
          this.tryDrop();
        }
      });

      global.addEventListener('keyup', (e) => {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keysHeld.left = false;
        if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keysHeld.right = false;
      });

      this.soundBtn.addEventListener('click', () => {
        this.audio.unlock();
        const muted = this.audio.toggleMute();
        safeStorageSet(STORAGE_MUTED_KEY, muted ? '1' : '0');
        this._syncSoundUI();
      });

      this.restartBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.resetGame();
      });

      this.modalRestartBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.resetGame();
      });
    }

    _syncSoundUI() {
      const muted = this.audio.isMuted();
      this.soundBtn.classList.toggle('muted', muted);
      this.soundBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
      this.soundOnIcon.classList.toggle('hidden', muted);
      this.soundOffIcon.classList.toggle('hidden', !muted);
      if (this.soundLabel) this.soundLabel.textContent = muted ? '静音' : '音效';
    }

    _bumpScoreUI() {
      this.scoreEl.textContent = String(this.score);
      this.bestEl.textContent = String(this.bestScore);
      this.scoreEl.classList.remove('bump');
      // Force reflow so rapid consecutive merges re-trigger bounce
      void this.scoreEl.offsetWidth;
      this.scoreEl.classList.add('bump');
      clearTimeout(this._scoreBumpTimer);
      this._scoreBumpTimer = setTimeout(() => this.scoreEl.classList.remove('bump'), 180);
    }

    _updatePreviewUI() {
      const curDef = C.getFruitDef(this.currentLevel);
      const nextDef = C.getFruitDef(this.nextLevel);
      this.currentFruitNameEl.textContent = curDef.name;
      this.nextFruitNameEl.textContent = nextDef.name;
      this.nextFruitLevelEl.textContent = `Lv.${nextDef.level}`;
      R.renderFruitIcon(this.nextCanvas, nextDef.level, {
        size: 72,
        expression: 'normal',
        time: this.time,
      });
    }

    _unlockLevel(level, animate) {
      if (level < 1 || level > 11) return;
      if (level > this.highestLevel) this.highestLevel = level;
      const isNew = !this.unlockedLevels.has(level);
      this.unlockedLevels.add(level);

      const el = this.evoItemEls.get(level);
      if (el) {
        el.classList.add('unlocked');
        if (isNew && animate) {
          el.classList.remove('just-unlocked');
          void el.offsetWidth;
          el.classList.add('just-unlocked');
        }
      }
      this.highestBadgeEl.textContent = `最高 Lv.${this.highestLevel}`;
    }

    _resetEvolutionUI() {
      this.unlockedLevels.clear();
      this.highestLevel = 1;
      for (const el of this.evoItemEls.values()) {
        el.classList.remove('unlocked', 'just-unlocked');
      }
      this.highestBadgeEl.textContent = '最高 Lv.1';
    }

    _ensureBodyMeta(bodyId) {
      let m = this.bodyMeta.get(bodyId);
      if (!m) {
        const s = hashSeed(bodyId);
        m = {
          blinkOffset: s * 5.0,
          blinkPeriod: 2.8 + s * 2.4,
          expr: 'normal',
          exprTimer: 0,
          glow: 0,
        };
        this.bodyMeta.set(bodyId, m);
      }
      return m;
    }

    resetGame() {
      this.world.reset();
      this.effects.reset();
      this.bodyMeta.clear();
      this.score = 0;
      this.mergeCount = 0;
      this.grandSlamCount = 0;
      this.combo = 0;
      this.maxCombo = 1;
      this.comboTimer = 0;
      this.cooldown = 0;
      this.spawnPop = 1;
      this.isGameOver = false;
      this.newRecord = false;
      this.activePointerId = null;

      this.currentLevel = C.pickNextDropLevel();
      this.nextLevel = C.pickNextDropLevel();
      this.aimX = C.BOX_WIDTH * 0.5;
      this.targetAimX = C.BOX_WIDTH * 0.5;

      this._resetEvolutionUI();
      this._unlockLevel(this.currentLevel, false);

      this.scoreEl.textContent = '0';
      this.bestEl.textContent = String(this.bestScore);
      this.comboPillEl.classList.add('hidden');
      this.dangerBannerEl.classList.add('hidden');
      this.cooldownTrackEl.classList.remove('active');
      this.cooldownBarEl.style.width = '0%';
      this.modalEl.classList.add('hidden');

      this._updatePreviewUI();
      this.lastFrameTs = null;
    }

    tryDrop(customX) {
      if (this.isGameOver || this.cooldown > 0) return false;
      const dropX = this.world.clampDropX(this.currentLevel, customX != null ? customX : this.aimX);
      const level = this.currentLevel;

      const body = this.world.dropFruit(level, dropX);
      this._unlockLevel(level, true);
      const meta = this._ensureBodyMeta(body.id);
      meta.expr = 'normal';
      this.effects.triggerJelly(body.id, 0.90, 1.12);
      this.effects.spawnDropPuff(body.x, body.y, level);
      this.audio.playDrop(level);

      // Rotate queue with 0.4s anti-spam cooldown
      this.cooldown = C.DROP_COOLDOWN;
      this.spawnPop = 0;
      this.currentLevel = this.nextLevel;
      this.nextLevel = C.pickNextDropLevel();
      this.targetAimX = this.world.clampDropX(this.currentLevel, this.targetAimX);
      this.aimX = this.world.clampDropX(this.currentLevel, this.aimX);
      this._updatePreviewUI();
      return true;
    }

    _processPhysicsEvents(events) {
      // Impacts -> soft bounce sound + cute dizzy blink + squash jelly
      if (events.impacts && events.impacts.length) {
        for (const imp of events.impacts) {
          this.audio.playBounce(imp.speed, imp.level);
          if (imp.speed > 175) {
            const sq = clamp((imp.speed - 140) / 850, 0.06, 0.22);
            if (imp.target === 'wall') {
              this.effects.triggerJelly(imp.bodyId, 1 - sq, 1 + sq * 0.85);
            } else {
              this.effects.triggerJelly(imp.bodyId, 1 + sq, 1 - sq * 0.85);
            }
            if (imp.speed > 260) {
              const meta = this._ensureBodyMeta(imp.bodyId);
              if (meta.exprTimer <= 0) {
                meta.expr = 'dizzy';
                meta.exprTimer = 0.26;
              }
            }
          }
        }
      }

      // Same-level merges
      if (events.merges && events.merges.length) {
        for (const m of events.merges) {
          this.mergeCount += 1;
          this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
          if (this.combo > this.maxCombo) this.maxCombo = this.combo;
          this.comboTimer = C.COMBO_WINDOW;

          const basePts = C.getFruitDef(m.level).mergeScore;
          const gained = basePts * this.combo;
          this.score += gained;
          if (this.score > this.bestScore) {
            this.bestScore = this.score;
            this.newRecord = true;
            safeStorageSet(STORAGE_BEST_KEY, this.bestScore);
          }

          this._unlockLevel(m.newLevel, true);
          this._bumpScoreUI();

          const meta = this._ensureBodyMeta(m.id);
          meta.expr = m.newLevel >= 10 ? 'happy' : 'surprised';
          meta.exprTimer = m.newLevel >= 10 ? 1.15 : 0.65;
          meta.glow = 1.0;

          this.effects.triggerJelly(m.id, 1.30, 0.74);
          this.effects.spawnMergeBurst(m.x, m.y, m.newLevel, this.combo, gained);
          this.audio.playMerge(m.newLevel, this.combo);
        }
      }

      // Ultimate Double-Watermelon Grand Slam (11 + 11)
      if (events.grandSlams && events.grandSlams.length) {
        for (const gs of events.grandSlams) {
          this.mergeCount += 1;
          this.grandSlamCount += 1;
          this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
          if (this.combo > this.maxCombo) this.maxCombo = this.combo;
          this.comboTimer = C.COMBO_WINDOW + 0.5;

          const gained = gs.baseScore * this.combo;
          this.score += gained;
          if (this.score > this.bestScore) {
            this.bestScore = this.score;
            this.newRecord = true;
            safeStorageSet(STORAGE_BEST_KEY, this.bestScore);
          }

          this._unlockLevel(11, true);
          this._bumpScoreUI();
          this.effects.spawnGrandSlam(gs.x, gs.y, gained);
          this.audio.playGrandSlam();
        }
      }

      // Danger warning ticks (3, 2, 1)
      if (events.dangerTick !== null && events.dangerTick !== undefined) {
        this.audio.playWarningTick(events.dangerTick);
      }

      // Overflow -> Game Over
      if (events.overflowed && !this.isGameOver) {
        this._triggerGameOver();
      }
    }

    _triggerGameOver() {
      this.isGameOver = true;
      this.activePointerId = null;
      this.dangerBannerEl.classList.add('hidden');

      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        this.newRecord = true;
        safeStorageSet(STORAGE_BEST_KEY, this.bestScore);
      }

      this.audio.playGameOver();

      const achDef = C.getFruitDef(this.highestLevel);
      this.achFruitNameEl.textContent = achDef.level === 11 ? '终极无敌大西瓜' : achDef.name;
      this.achFruitLevelEl.textContent = `Lv.${achDef.level} / 11`;
      R.renderFruitIcon(this.achievementCanvas, achDef.level, {
        size: 84,
        expression: 'happy',
        time: 1.5,
      });

      this.finalScoreEl.textContent = String(this.score);
      this.finalBestEl.textContent = String(this.bestScore);
      this.finalMergesEl.textContent = String(this.mergeCount);
      this.finalComboEl.textContent = `×${this.maxCombo}`;
      this.newRecordBadgeEl.classList.toggle('hidden', !this.newRecord || this.score === 0);

      if (this.grandSlamCount > 0) {
        this.finalSlamsEl.textContent = String(this.grandSlamCount);
        this.slamSummaryEl.classList.remove('hidden');
      } else {
        this.slamSummaryEl.classList.add('hidden');
      }

      this.modalEl.classList.remove('hidden');
    }

    stepSimulation(dt) {
      const clampedDt = clamp(dt, 0, 0.05);
      this.time += clampedDt;

      // Keyboard steering
      if (!this.isGameOver) {
        const steerSpeed = 320;
        if (this.keysHeld.left) this.targetAimX -= steerSpeed * clampedDt;
        if (this.keysHeld.right) this.targetAimX += steerSpeed * clampedDt;
        this.targetAimX = this.world.clampDropX(this.currentLevel, this.targetAimX);
        const lerpRate = 1 - Math.exp(-22 * clampedDt);
        this.aimX = this.world.clampDropX(this.currentLevel, this.aimX + (this.targetAimX - this.aimX) * lerpRate);
      }

      // Cooldown & pop-in animation
      if (this.cooldown > 0) {
        this.cooldown = Math.max(0, this.cooldown - clampedDt);
        const ratio = this.cooldown / C.DROP_COOLDOWN;
        this.cooldownTrackEl.classList.add('active');
        this.cooldownBarEl.style.width = `${Math.round((1 - ratio) * 100)}%`;
      } else {
        this.cooldownTrackEl.classList.remove('active');
        this.cooldownBarEl.style.width = '0%';
      }
      this.spawnPop = Math.min(1, this.spawnPop + clampedDt * 5.2);

      // Combo decay + pill visibility
      if (this.comboTimer > 0) {
        this.comboTimer = Math.max(0, this.comboTimer - clampedDt);
        if (this.combo >= 2) {
          this.comboTextEl.textContent = `Combo ×${this.combo}!`;
          this.comboPillEl.classList.remove('hidden');
        }
      } else if (this.combo !== 0) {
        this.combo = 0;
        this.comboPillEl.classList.add('hidden');
      }

      // Advance effects (includes brief tasteful hitstop during Grand Slam)
      const fxState = this.effects.step(clampedDt);

      // Advance physics (skip while frozen on hitstop or after game over)
      if (!this.isGameOver && !fxState.hitstopActive) {
        const events = this.world.step(clampedDt);
        this._processPhysicsEvents(events);
      }

      // Update per-body animation metadata & prune removed bodies
      const state = this.world.getState();
      const activeIds = new Set();
      for (const b of state.bodies) {
        activeIds.add(b.id);
        const m = this._ensureBodyMeta(b.id);
        if (m.exprTimer > 0) {
          m.exprTimer = Math.max(0, m.exprTimer - clampedDt);
          if (m.exprTimer === 0) m.expr = 'normal';
        }
        if (m.glow > 0) {
          m.glow = Math.max(0, m.glow - clampedDt * 1.45);
        }
      }
      for (const id of this.bodyMeta.keys()) {
        if (!activeIds.has(id)) this.bodyMeta.delete(id);
      }
      this.effects.pruneJellies(activeIds);

      // Update danger banner outside canvas
      if (!this.isGameOver && state.dangerActive) {
        const rem = Math.max(0, C.DANGER_DURATION - state.dangerTimer);
        this.dangerCountdownEl.textContent = rem.toFixed(1);
        this.dangerBannerEl.classList.remove('hidden');
      } else {
        this.dangerBannerEl.classList.add('hidden');
      }
    }

    render() {
      const ctx = this.ctx;
      const shake = this.effects.getShakeOffset();
      const state = this.world.getState();

      ctx.clearRect(0, 0, CANVAS_LOGICAL_W, CANVAS_LOGICAL_H);
      ctx.save();
      ctx.translate(PAD_X + shake.x, PAD_TOP + shake.y);

      // 1. Frosted cream-glass jar backdrop & danger line
      R.drawPlayfieldBackdrop(ctx, C.BOX_WIDTH, C.BOX_HEIGHT, C.DANGER_Y, state, this.time);

      // 2. Vertical dashed aiming line + landing ghost ring
      if (!this.isGameOver) {
        const landingY = this.world.predictDropY(this.currentLevel, this.aimX);
        const cdRatio = clamp(this.cooldown / C.DROP_COOLDOWN, 0, 1);
        R.drawAimGuide(ctx, this.aimX, C.SPAWN_Y, landingY, this.currentLevel, cdRatio, this.time);
      }

      // 3. Active physical fruits (clipped gently only below floor/outside extremes so crowns stay visible)
      for (const b of state.bodies) {
        const meta = this._ensureBodyMeta(b.id);
        const jelly = this.effects.getJellyScale(b.id);

        // Compute natural periodic blink
        let expr = meta.expr;
        let blinkProgress = 0;
        if (b.inDanger) {
          expr = 'panic';
        } else if (expr === 'normal') {
          const cycle = (this.time + meta.blinkOffset) % meta.blinkPeriod;
          if (cycle < 0.14) {
            blinkProgress = Math.sin((cycle / 0.14) * Math.PI);
          }
        }

        const dangerPulse = b.inDanger ? (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(this.time * 12))) : 0;

        R.drawFruit(ctx, b.x, b.y, b.level, {
          radius: b.r,
          angle: b.angle,
          scaleX: jelly.scaleX,
          scaleY: jelly.scaleY,
          expression: expr,
          blinkProgress,
          dangerPulse,
          highlightGlow: meta.glow,
          time: this.time,
          shadow: false,
        });
      }

      // 4. Held "current" fruit awaiting release above danger line
      if (!this.isGameOver) {
        const cdRatio = clamp(this.cooldown / C.DROP_COOLDOWN, 0, 1);
        const bob = Math.sin(this.time * 3.8) * 1.8;
        const ease = 1 - Math.pow(1 - this.spawnPop, 3);
        const popScale = 0.35 + 0.65 * ease + (this.spawnPop < 1 ? Math.sin(this.spawnPop * Math.PI) * 0.10 : 0);
        const heldDef = C.getFruitDef(this.currentLevel);
        const overlappingTop = state.bodies.some(
          (b) => Math.hypot(b.x - this.aimX, b.y - C.SPAWN_Y) < b.r + heldDef.radius - 2
        );
        const alpha = (0.48 + 0.52 * (1 - cdRatio)) * (overlappingTop ? 0.52 : 1);
        const previewScale = cdRatio > 0 ? popScale * (0.76 + 0.24 * (1 - cdRatio)) : 1;

        R.drawFruit(ctx, this.aimX, C.SPAWN_Y + bob, this.currentLevel, {
          scaleX: previewScale,
          scaleY: previewScale,
          alpha,
          expression: cdRatio > 0.3 ? 'blink' : (overlappingTop ? 'surprised' : 'normal'),
          time: this.time,
          shadow: !overlappingTop,
        });
      }

      // 5. Juice splashes, seeds, shockwaves, confetti & floating score/combo popups
      this.effects.render(ctx);

      // 6. Glass sheen & caramel jar foreground outline
      R.drawBoxForeground(ctx, C.BOX_WIDTH, C.BOX_HEIGHT);

      ctx.restore();
    }

    _startLoop() {
      const tick = (ts) => {
        if (this.lastFrameTs === null) this.lastFrameTs = ts;
        const dt = (ts - this.lastFrameTs) / 1000;
        this.lastFrameTs = ts;

        this.stepSimulation(dt);
        this.render();
        this.rafId = global.requestAnimationFrame(tick);
      };
      this.rafId = global.requestAnimationFrame(tick);
    }

    // Read-only state snapshot (plus minimal helpers for deterministic automated tests)
    getSnapshot() {
      const st = this.world.getState();
      return {
        score: this.score,
        bestScore: this.bestScore,
        mergeCount: this.mergeCount,
        grandSlamCount: this.grandSlamCount,
        combo: this.combo,
        maxCombo: this.maxCombo,
        highestLevel: this.highestLevel,
        unlockedLevels: Array.from(this.unlockedLevels).sort((a, b) => a - b),
        currentLevel: this.currentLevel,
        nextLevel: this.nextLevel,
        aimX: this.aimX,
        cooldown: this.cooldown,
        muted: this.audio.isMuted(),
        isGameOver: this.isGameOver,
        newRecord: this.newRecord,
        bodyCount: st.bodies.length,
        bodies: st.bodies.map((b) => ({
          id: b.id,
          level: b.level,
          x: b.x,
          y: b.y,
          vx: b.vx,
          vy: b.vy,
          r: b.r,
          angle: b.angle,
          hasContact: b.hasContact,
          landedTime: b.landedTime,
          inDanger: b.inDanger,
        })),
        dangerActive: st.dangerActive,
        dangerTimer: st.dangerTimer,
        overflowed: st.overflowed,
        effects: this.effects.getStats(),
      };
    }
  }

  function boot() {
    const game = new SuikaGame();
    global.__suika = {
      getState: () => game.getSnapshot(),
      reset: () => game.resetGame(),
      drop: (x) => game.tryDrop(x),
      stepSeconds: (secs) => {
        const steps = Math.max(1, Math.round(secs * 60));
        for (let i = 0; i < steps; i++) game.stepSimulation(1 / 60);
        game.render();
        return game.getSnapshot();
      },
      spawnForTest: (level, x, y, opts) => {
        const b = game.world.spawnBody(level, x, y, opts);
        game._unlockLevel(level, false);
        game._ensureBodyMeta(b.id);
        return b.id;
      },
      clearBodiesForTest: () => {
        game.world.reset();
        game.effects.reset();
        game.bodyMeta.clear();
      },
      setQueueForTest: (cur, next) => {
        game.currentLevel = cur;
        game.nextLevel = next;
        game.cooldown = 0;
        game._updatePreviewUI();
      },
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
