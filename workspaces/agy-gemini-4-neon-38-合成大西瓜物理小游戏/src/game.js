(function (global) {
  'use strict';

  const Suika = (global.Suika = global.Suika || {});

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function safeStorageGet(key, fallback) {
    try {
      const v = global.localStorage && global.localStorage.getItem(key);
      return v == null ? fallback : v;
    } catch (_) {
      return fallback;
    }
  }

  function safeStorageSet(key, val) {
    try {
      if (global.localStorage) global.localStorage.setItem(key, String(val));
    } catch (_) {
      // Ignore private browsing / storage errors
    }
  }

  class SuikaGame {
    constructor() {
      const cfg = Suika.CONFIG;
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas ? this.canvas.getContext('2d') : null;

      // UI references
      this.elScore = document.getElementById('scoreValue');
      this.elBest = document.getElementById('bestScoreValue');
      this.elMobileScore = document.getElementById('mobileScoreValue');
      this.elMobileBest = document.getElementById('mobileBestValue');
      this.elComboBadge = document.getElementById('comboBadge');
      this.elNextCanvas = document.getElementById('nextFruitCanvas');
      this.elMobileNextCanvas = document.getElementById('mobileNextCanvas');
      this.elNextName = document.getElementById('nextFruitName');
      this.elEvoList = document.getElementById('evolutionList');
      this.elEvoProgress = document.getElementById('evoProgress');
      this.elBrandIcon = document.getElementById('brandIcon');

      this.elMuteBtn = document.getElementById('muteBtn');
      this.elMuteIcon = document.getElementById('muteIcon');
      this.elMuteLabel = document.getElementById('muteLabel');
      this.elMobileMuteBtn = document.getElementById('mobileMuteBtn');
      this.elRestartBtn = document.getElementById('restartBtn');
      this.elMobileRestartBtn = document.getElementById('mobileRestartBtn');

      // Game Over Modal elements
      this.elModal = document.getElementById('gameOverModal');
      this.elNewRecord = document.getElementById('newRecordRibbon');
      this.elFinalScore = document.getElementById('finalScoreValue');
      this.elFinalBest = document.getElementById('finalBestScoreValue');
      this.elFinalMaxFruitCanvas = document.getElementById('finalMaxFruitCanvas');
      this.elFinalMaxFruitName = document.getElementById('finalMaxFruitName');
      this.elFinalMerges = document.getElementById('finalMergesValue');
      this.elFinalMaxCombo = document.getElementById('finalMaxComboValue');
      this.elFinalGrandSlams = document.getElementById('finalGrandSlamsValue');
      this.elPlayAgainBtn = document.getElementById('playAgainBtn');

      // Core subsystems
      this.audio = new Suika.AudioEngine();
      this.vfx = new Suika.VFXSystem();
      this.world = new Suika.PhysicsWorld({
        onMerge: (evt) => this._handleMerge(evt),
        onImpact: (evt) => this._handleImpact(evt),
        onGameOver: () => this._handleGameOver(),
      });

      // State
      this.score = 0;
      this.bestScore = Math.max(0, parseInt(safeStorageGet(cfg.STORAGE_KEY_BEST, '0'), 10) || 0);
      this.bestScoreAtStart = this.bestScore;
      this.allTimeMaxLevel = Math.max(0, parseInt(safeStorageGet(cfg.STORAGE_KEY_BEST_FRUIT, '0'), 10) || 0);
      this.maxUnlockedLevel = 0;
      this.unlockedSet = new Set();

      this.currentLevel = 0;
      this.nextLevel = 0;
      this.aimX = (cfg.WALL_LEFT + cfg.WALL_RIGHT) * 0.5;
      this.dropCooldown = 0;
      this.dropReadyAnim = 1;
      this.isGameOver = false;

      this.comboCount = 0;
      this.lastMergeTime = -10;
      this.comboBannerTimer = 0;
      this.maxCombo = 1;
      this.mergeCount = 0;
      this.grandSlams = 0;
      this.dropCount = 0;

      this.lastDangerTickSec = -1;
      this.isTouching = false;
      this.keysHeld = { left: false, right: false };

      this._rafId = null;
      this._lastFrameTs = 0;
      this._accumulator = 0;
      this._evoItems = [];

      this._initCanvasDPR();
      this._buildEvolutionGuide();
      this._renderBrandIcon();
      this._bindEvents();
      this._syncMuteUI();
      this.resetGame(false);
      this.startLoop();
    }

    _initCanvasDPR() {
      if (!this.canvas || !this.ctx) return;
      const cfg = Suika.CONFIG;
      const dpr = Math.min(Math.max(global.devicePixelRatio || 1, 1), 2);
      this.dpr = dpr;
      this.canvas.width = Math.round(cfg.CANVAS_WIDTH * dpr);
      this.canvas.height = Math.round(cfg.CANVAS_HEIGHT * dpr);
    }

    _renderBrandIcon() {
      if (this.elBrandIcon) {
        Suika.Renderer.renderFruitIcon(this.elBrandIcon, 10, 'happy');
      }
    }

    _buildEvolutionGuide() {
      if (!this.elEvoList) return;
      this.elEvoList.innerHTML = '';
      this._evoItems = [];

      Suika.FRUITS.forEach((f, idx) => {
        const li = document.createElement('li');
        li.className = 'evo-item';
        li.dataset.level = String(idx);

        const rank = document.createElement('span');
        rank.className = 'evo-rank';
        rank.textContent = String(f.level);

        const iconCanvas = document.createElement('canvas');
        iconCanvas.className = 'evo-icon';
        iconCanvas.width = 28;
        iconCanvas.height = 28;

        const nameSpan = document.createElement('span');
        nameSpan.className = 'evo-name';
        nameSpan.textContent = f.name;

        const scoreSpan = document.createElement('span');
        scoreSpan.className = 'evo-score';
        scoreSpan.textContent = `+${f.score}`;

        li.appendChild(rank);
        li.appendChild(iconCanvas);
        li.appendChild(nameSpan);
        li.appendChild(scoreSpan);
        this.elEvoList.appendChild(li);

        Suika.Renderer.renderFruitIcon(iconCanvas, idx, idx === 10 ? 'happy' : 'normal');
        this._evoItems.push(li);
      });
    }

    _bindEvents() {
      if (this.canvas) {
        this.canvas.addEventListener('pointermove', (e) => {
          if (this.isGameOver) return;
          if (e.pointerType !== 'mouse' && !this.isTouching) return;
          this._updateAimFromClientX(e.clientX);
        });

        this.canvas.addEventListener('pointerdown', (e) => {
          this.audio.unlock();
          if (this.isGameOver) return;
          if (e.button != null && e.button !== 0 && e.pointerType === 'mouse') return;

          this._updateAimFromClientX(e.clientX);
          if (e.pointerType === 'mouse') {
            this.tryDrop();
          } else {
            this.isTouching = true;
            if (this.canvas.setPointerCapture) {
              try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
            }
          }
        });

        const finishTouch = (e) => {
          if (!this.isTouching) return;
          this.isTouching = false;
          if (e && typeof e.clientX === 'number') {
            this._updateAimFromClientX(e.clientX);
          }
          if (!this.isGameOver) {
            this.tryDrop();
          }
        };

        this.canvas.addEventListener('pointerup', finishTouch);
        this.canvas.addEventListener('pointercancel', () => {
          this.isTouching = false;
        });
      }

      // Keyboard accessibility
      global.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
          this.keysHeld.left = true;
        } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
          this.keysHeld.right = true;
        } else if (e.key === ' ' || e.key === 'Enter') {
          if (this.isGameOver) {
            e.preventDefault();
            this.resetGame(true);
          } else if (document.activeElement === document.body || document.activeElement === this.canvas) {
            e.preventDefault();
            this.audio.unlock();
            this.tryDrop();
          }
        }
      });

      global.addEventListener('keyup', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
          this.keysHeld.left = false;
        } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
          this.keysHeld.right = false;
        }
      });

      const handleToggleMute = () => {
        this.audio.unlock();
        this.audio.toggleMute();
        if (!this.audio.isMuted()) this.audio.playUiClick();
        this._syncMuteUI();
      };

      const handleRestart = () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.resetGame(true);
      };

      if (this.elMuteBtn) this.elMuteBtn.addEventListener('click', handleToggleMute);
      if (this.elMobileMuteBtn) this.elMobileMuteBtn.addEventListener('click', handleToggleMute);
      if (this.elRestartBtn) this.elRestartBtn.addEventListener('click', handleRestart);
      if (this.elMobileRestartBtn) this.elMobileRestartBtn.addEventListener('click', handleRestart);
      if (this.elPlayAgainBtn) this.elPlayAgainBtn.addEventListener('click', handleRestart);

      global.addEventListener('resize', () => {
        this._initCanvasDPR();
        Suika.Renderer.clearCache();
        this._renderNextPreview();
        this._renderBrandIcon();
      });
    }

    _updateAimFromClientX(clientX) {
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      const cfg = Suika.CONFIG;
      const logicalX = ((clientX - rect.left) / rect.width) * cfg.CANVAS_WIDTH;
      this.setAimX(logicalX);
    }

    setAimX(x) {
      const cfg = Suika.CONFIG;
      const r = Suika.FRUITS[this.currentLevel].radius;
      this.aimX = clamp(x, cfg.WALL_LEFT + r, cfg.WALL_RIGHT - r);
    }

    resetGame(playSound) {
      const cfg = Suika.CONFIG;
      this.world.reset();
      this.vfx.reset();

      this.score = 0;
      this.bestScoreAtStart = this.bestScore;
      this.maxUnlockedLevel = 0;
      this.unlockedSet.clear();
      this.comboCount = 0;
      this.lastMergeTime = -10;
      this.comboBannerTimer = 0;
      this.maxCombo = 1;
      this.mergeCount = 0;
      this.grandSlams = 0;
      this.dropCount = 0;
      this.dropCooldown = 0;
      this.dropReadyAnim = 1;
      this.lastDangerTickSec = -1;
      this.isGameOver = false;
      this.isTouching = false;

      // Start with Lv 1..3 gentle opener and roll NEXT strictly from Lv 1..5
      this.currentLevel = Suika.pickRandomDropLevel();
      this.nextLevel = Suika.pickRandomDropLevel();
      this._recordUnlocked(this.currentLevel);
      this.aimX = (cfg.WALL_LEFT + cfg.WALL_RIGHT) * 0.5;
      this.setAimX(this.aimX);

      if (this.elModal) this.elModal.classList.add('hidden');
      if (this.elComboBadge) this.elComboBadge.classList.add('hidden');

      this._syncScoreUI(false);
      this._renderNextPreview();
      this._syncEvolutionUI();

      if (playSound) {
        this.audio.playDrop(this.currentLevel);
      }
    }

    /**
     * Attempts to drop the current fruit at `this.aimX`.
     * Enforces the strict 0.4s anti-spam cooldown (`CONFIG.DROP_COOLDOWN`).
     * Returns the spawned physics body if dropped, or null if blocked.
     */
    tryDrop() {
      if (this.isGameOver || this.dropCooldown > 0) return null;

      const cfg = Suika.CONFIG;
      const levelToDrop = this.currentLevel;
      const r = Suika.FRUITS[levelToDrop].radius;
      const dropX = clamp(this.aimX, cfg.WALL_LEFT + r, cfg.WALL_RIGHT - r);

      const body = this.world.spawnFruit(levelToDrop, dropX, cfg.SPAWN_Y, {
        vx: 0,
        vy: 12,
        age: 0,
      });

      this.dropCount++;
      this.dropCooldown = cfg.DROP_COOLDOWN;
      this.dropReadyAnim = 0;
      this._recordUnlocked(levelToDrop);

      this.audio.playDrop(levelToDrop);
      this.vfx.spawnDropPuff(dropX, cfg.SPAWN_Y, levelToDrop);

      // Advance queue: Next -> Current, roll fresh Next (Lv 1..5 only)
      this.currentLevel = this.nextLevel;
      this.nextLevel = Suika.pickRandomDropLevel();
      this.setAimX(this.aimX);
      this._renderNextPreview();
      this._syncEvolutionUI();

      return body;
    }

    _handleImpact(evt) {
      if (this.isGameOver) return;
      this.audio.playImpact(evt.speed, evt.body ? evt.body.level : 0);
    }

    _handleMerge(evt) {
      const cfg = Suika.CONFIG;
      const now = this.world.time;

      if (now - this.lastMergeTime <= cfg.COMBO_WINDOW) {
        this.comboCount += 1;
      } else {
        this.comboCount = 1;
      }
      this.lastMergeTime = now;
      this.mergeCount += 1;
      if (this.comboCount > this.maxCombo) {
        this.maxCombo = this.comboCount;
      }

      const comboMult = 1 + (this.comboCount - 1) * 0.5;
      let scoreGain = 0;

      if (evt.isGrandSlam) {
        // Double-Watermelon Grand Slam: Double critical bonus!
        this.grandSlams += 1;
        scoreGain = Math.round(cfg.GRAND_SLAM_BASE_SCORE * 2 * comboMult);
        this._recordUnlocked(Suika.FRUITS.length - 1);
        this.audio.playGrandSlam();
      } else {
        const def = Suika.FRUITS[evt.level];
        scoreGain = Math.round(def.score * comboMult);
        this._recordUnlocked(evt.level);
        this.audio.playMerge(evt.level, this.comboCount);
      }

      this.score += scoreGain;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        safeStorageSet(cfg.STORAGE_KEY_BEST, this.bestScore);
      }

      this.vfx.spawnMergeEffect({
        x: evt.x,
        y: evt.y,
        level: evt.level,
        scoreGain,
        combo: this.comboCount,
        isGrandSlam: evt.isGrandSlam,
      });

      if (this.comboCount >= 2) {
        this.comboBannerTimer = 1.6;
        if (this.elComboBadge) {
          this.elComboBadge.textContent =
            this.comboCount >= 4 ? `Combo x${this.comboCount}! 🔥` : `Combo x${this.comboCount}!`;
          this.elComboBadge.classList.remove('hidden');
          // Restart bounce animation cleanly
          this.elComboBadge.style.animation = 'none';
          void this.elComboBadge.offsetWidth;
          this.elComboBadge.style.animation = '';
        }
      }

      this._syncScoreUI(true);
      this._syncEvolutionUI();
    }

    _handleGameOver() {
      if (this.isGameOver) return;
      this.isGameOver = true;
      this.isTouching = false;

      const cfg = Suika.CONFIG;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        safeStorageSet(cfg.STORAGE_KEY_BEST, this.bestScore);
      }

      this.audio.playGameOver();
      this._showGameOverModal();
    }

    _showGameOverModal() {
      if (!this.elModal) return;
      const maxDef = Suika.FRUITS[this.maxUnlockedLevel];
      const isNewRecord = this.score > 0 && this.score > this.bestScoreAtStart;

      if (this.elNewRecord) {
        this.elNewRecord.classList.toggle('hidden', !isNewRecord);
      }
      if (this.elFinalScore) this.elFinalScore.textContent = String(this.score);
      if (this.elFinalBest) this.elFinalBest.textContent = String(this.bestScore);
      if (this.elFinalMaxFruitName) {
        this.elFinalMaxFruitName.textContent = `Lv.${maxDef.level} ${maxDef.name}`;
      }
      if (this.elFinalMaxFruitCanvas) {
        Suika.Renderer.renderFruitIcon(
          this.elFinalMaxFruitCanvas,
          this.maxUnlockedLevel,
          this.maxUnlockedLevel >= 8 ? 'happy' : 'normal'
        );
      }
      if (this.elFinalMerges) this.elFinalMerges.textContent = String(this.mergeCount);
      if (this.elFinalMaxCombo) this.elFinalMaxCombo.textContent = `x${this.maxCombo}`;
      if (this.elFinalGrandSlams) this.elFinalGrandSlams.textContent = String(this.grandSlams);

      this.elModal.classList.remove('hidden');
    }

    _recordUnlocked(level) {
      const cfg = Suika.CONFIG;
      this.unlockedSet.add(level);
      if (level > this.maxUnlockedLevel) {
        this.maxUnlockedLevel = level;
      }
      if (level > this.allTimeMaxLevel) {
        this.allTimeMaxLevel = level;
        safeStorageSet(cfg.STORAGE_KEY_BEST_FRUIT, this.allTimeMaxLevel);
      }
    }

    _syncScoreUI(animatePop) {
      const s = String(this.score);
      const b = String(this.bestScore);
      if (this.elScore) {
        this.elScore.textContent = s;
        if (animatePop) {
          this.elScore.classList.remove('pop');
          void this.elScore.offsetWidth;
          this.elScore.classList.add('pop');
          setTimeout(() => {
            if (this.elScore) this.elScore.classList.remove('pop');
          }, 150);
        }
      }
      if (this.elBest) this.elBest.textContent = b;
      if (this.elMobileScore) this.elMobileScore.textContent = s;
      if (this.elMobileBest) this.elMobileBest.textContent = b;
    }

    _renderNextPreview() {
      const def = Suika.FRUITS[this.nextLevel];
      if (this.elNextCanvas) {
        Suika.Renderer.renderFruitIcon(this.elNextCanvas, this.nextLevel, 'normal');
      }
      if (this.elMobileNextCanvas) {
        Suika.Renderer.renderFruitIcon(this.elMobileNextCanvas, this.nextLevel, 'normal');
      }
      if (this.elNextName) {
        this.elNextName.textContent = `Lv.${def.level} ${def.name}`;
      }
    }

    _syncEvolutionUI() {
      if (this.elEvoProgress) {
        this.elEvoProgress.textContent = `${this.maxUnlockedLevel + 1} / ${Suika.FRUITS.length}`;
      }
      for (let i = 0; i < this._evoItems.length; i++) {
        const li = this._evoItems[i];
        const unlocked = i <= this.maxUnlockedLevel || this.unlockedSet.has(i);
        li.classList.toggle('unlocked', unlocked);
        li.classList.toggle('highest', i === this.maxUnlockedLevel);
      }
    }

    _syncMuteUI() {
      const muted = this.audio.isMuted();
      if (this.elMuteIcon) this.elMuteIcon.textContent = muted ? '🔇' : '🔊';
      if (this.elMuteLabel) this.elMuteLabel.textContent = muted ? '音效关闭' : '音效开启';
      if (this.elMuteBtn) {
        this.elMuteBtn.classList.toggle('muted', muted);
        this.elMuteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
      }
      if (this.elMobileMuteBtn) {
        this.elMobileMuteBtn.textContent = muted ? '🔇' : '🔊';
      }
    }

    /**
     * Advances game simulation by one fixed step (`CONFIG.FIXED_DT`).
     * Exposed cleanly so both the RAF loop and deterministic tests can step the game.
     */
    updateFixed(dt) {
      const cfg = Suika.CONFIG;
      const stepDt = dt == null ? cfg.FIXED_DT : dt;

      if (!this.isGameOver) {
        // Keyboard horizontal aim glide
        const moveSpeed = 320;
        if (this.keysHeld.left) this.setAimX(this.aimX - moveSpeed * stepDt);
        if (this.keysHeld.right) this.setAimX(this.aimX + moveSpeed * stepDt);

        if (this.dropCooldown > 0) {
          this.dropCooldown = Math.max(0, this.dropCooldown - stepDt);
        } else if (this.dropReadyAnim < 1) {
          this.dropReadyAnim = Math.min(1, this.dropReadyAnim + stepDt * 6.5);
        }

        if (this.comboBannerTimer > 0) {
          this.comboBannerTimer -= stepDt;
          if (this.comboBannerTimer <= 0 && this.elComboBadge) {
            this.elComboBadge.classList.add('hidden');
          }
        }

        this.world.step(stepDt);

        // Danger countdown audio tick (once per countdown second)
        if (this.world.dangerActive && !this.isGameOver) {
          const remaining = Math.max(0, cfg.DANGER_COUNTDOWN - this.world.dangerTimer);
          const secBucket = Math.ceil(remaining);
          if (secBucket !== this.lastDangerTickSec && secBucket > 0) {
            this.lastDangerTickSec = secBucket;
            this.audio.playDangerTick(remaining);
          }
        } else {
          this.lastDangerTickSec = -1;
        }
      }

      this.vfx.update(stepDt);
    }

    /**
     * Finds the landing Y coordinate along the vertical drop path at `aimX` for the aiming guideline.
     */
    _computeAimGuideEndY() {
      const cfg = Suika.CONFIG;
      const curR = Suika.FRUITS[this.currentLevel].radius;
      let hitY = cfg.FLOOR_Y;

      for (let i = 0; i < this.world.bodies.length; i++) {
        const b = this.world.bodies[i];
        const dx = Math.abs(b.x - this.aimX);
        const sumR = curR + b.r;
        if (dx < sumR) {
          const contactCenterY = b.y - Math.sqrt(sumR * sumR - dx * dx);
          const contactVisualY = contactCenterY + curR;
          if (contactVisualY < hitY && contactVisualY > cfg.SPAWN_Y + curR) {
            hitY = contactVisualY;
          }
        }
      }
      return hitY;
    }

    render() {
      if (!this.ctx || !this.canvas) return;
      const ctx = this.ctx;
      const cfg = Suika.CONFIG;
      const w = cfg.CANVAS_WIDTH;
      const h = cfg.CANVAS_HEIGHT;

      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Clear background with warm sunlit cream gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#fffdf6');
      bgGrad.addColorStop(0.2, '#fef8e8');
      bgGrad.addColorStop(1, '#faeccd');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Apply micro screen shake cleanly to jar interior
      const shake = this.vfx.getShakeOffset();
      ctx.translate(shake.x, shake.y);

      // Draw glass jar interior background (below danger zone)
      this._renderJarContainer(ctx);

      // Draw translucent vertical dashed aiming guide + top ready-to-drop fruit
      if (!this.isGameOver) {
        this._renderDropperAndAimGuide(ctx);
      }

      // Draw danger warning zone backdrop behind fruits
      this._renderDangerBackdrop(ctx);

      // Draw all active rigid-body fruits with live rotation, jelly scale, and expressions
      const bodies = this.world.bodies;
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const jelly = this.world.getJellyScale(b);
        const expr = this.world.getVisualExpression(b);
        Suika.Renderer.drawFruit(ctx, {
          level: b.level,
          x: b.x,
          y: b.y,
          angle: b.angle,
          scaleX: jelly.scaleX,
          scaleY: jelly.scaleY,
          expr,
          shadow: true,
        });
      }

      // Draw danger red dashed line & pulsing 3s countdown badge ABOVE fruits so never occluded!
      this._renderDangerOverlay(ctx);

      // Draw front glass rim specular highlight along jar walls
      this._renderJarForegroundGlass(ctx);

      // Draw VFX layer (rings, juice particles, seeds, stars, score & Combo popups, banners)
      this.vfx.render(ctx);

      ctx.restore();
    }

    _renderJarContainer(ctx) {
      const cfg = Suika.CONFIG;
      const innerX = cfg.WALL_LEFT;
      const innerW = cfg.WALL_RIGHT - cfg.WALL_LEFT;
      const jarTop = cfg.DANGER_Y - 12;
      const jarH = cfg.FLOOR_Y - jarTop;

      ctx.save();

      // Soft warm jar interior tint
      const jarGrad = ctx.createLinearGradient(innerX, jarTop, innerX, cfg.FLOOR_Y);
      jarGrad.addColorStop(0, 'rgba(255, 252, 242, 0.72)');
      jarGrad.addColorStop(1, 'rgba(245, 224, 184, 0.45)');
      ctx.fillStyle = jarGrad;
      ctx.beginPath();
      ctx.roundRect(innerX, jarTop, innerW, jarH, [4, 4, 14, 14]);
      ctx.fill();

      // Subtle vertical orchard notebook stripes inside jar
      ctx.strokeStyle = 'rgba(214, 174, 114, 0.14)';
      ctx.lineWidth = 1;
      for (let x = innerX + 42; x < cfg.WALL_RIGHT; x += 42) {
        ctx.beginPath();
        ctx.moveTo(x, jarTop + 6);
        ctx.lineTo(x, cfg.FLOOR_Y - 8);
        ctx.stroke();
      }

      // Wooden container walls & floor U-frame
      ctx.strokeStyle = '#c58648';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(innerX - 3, jarTop);
      ctx.lineTo(innerX - 3, cfg.FLOOR_Y - 10);
      ctx.quadraticCurveTo(innerX - 3, cfg.FLOOR_Y + 3, innerX + 10, cfg.FLOOR_Y + 3);
      ctx.lineTo(cfg.WALL_RIGHT - 10, cfg.FLOOR_Y + 3);
      ctx.quadraticCurveTo(cfg.WALL_RIGHT + 3, cfg.FLOOR_Y + 3, cfg.WALL_RIGHT + 3, cfg.FLOOR_Y - 10);
      ctx.lineTo(cfg.WALL_RIGHT + 3, jarTop);
      ctx.stroke();

      // Warm dark inner rim line for crisp boundary clarity
      ctx.strokeStyle = 'rgba(130, 74, 30, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(innerX, jarTop);
      ctx.lineTo(innerX, cfg.FLOOR_Y - 10);
      ctx.quadraticCurveTo(innerX, cfg.FLOOR_Y, innerX + 10, cfg.FLOOR_Y);
      ctx.lineTo(cfg.WALL_RIGHT - 10, cfg.FLOOR_Y);
      ctx.quadraticCurveTo(cfg.WALL_RIGHT, cfg.FLOOR_Y, cfg.WALL_RIGHT, cfg.FLOOR_Y - 10);
      ctx.lineTo(cfg.WALL_RIGHT, jarTop);
      ctx.stroke();

      ctx.restore();
    }

    _renderJarForegroundGlass(ctx) {
      const cfg = Suika.CONFIG;
      const jarTop = cfg.DANGER_Y;
      ctx.save();
      // Left vertical glass sheen
      const sheenGrad = ctx.createLinearGradient(cfg.WALL_LEFT + 6, 0, cfg.WALL_LEFT + 22, 0);
      sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
      sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sheenGrad;
      ctx.fillRect(cfg.WALL_LEFT + 6, jarTop + 12, 16, cfg.FLOOR_Y - jarTop - 28);
      ctx.restore();
    }

    _renderDropperAndAimGuide(ctx) {
      const cfg = Suika.CONFIG;
      const def = Suika.FRUITS[this.currentLevel];
      const curR = def.radius;
      const x = clamp(this.aimX, cfg.WALL_LEFT + curR, cfg.WALL_RIGHT - curR);
      const bob = Math.sin(this.world.time * 4.2) * 1.8;
      const spawnY = cfg.SPAWN_Y + bob;
      const guideEndY = this._computeAimGuideEndY();
      const ready = this.dropCooldown <= 0;

      ctx.save();

      // Subtle translucent vertical dashed aiming guide
      const guideGrad = ctx.createLinearGradient(x, spawnY + curR, x, guideEndY);
      guideGrad.addColorStop(0, ready ? 'rgba(182, 114, 46, 0.56)' : 'rgba(182, 114, 46, 0.22)');
      guideGrad.addColorStop(1, ready ? 'rgba(182, 114, 46, 0.22)' : 'rgba(182, 114, 46, 0.08)');
      ctx.strokeStyle = guideGrad;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 7]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, spawnY + curR + 2);
      ctx.lineTo(x, guideEndY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Delicate landing dot along aiming guide
      if (ready) {
        ctx.fillStyle = 'rgba(218, 128, 42, 0.42)';
        ctx.beginPath();
        ctx.arc(x, Math.min(guideEndY, cfg.FLOOR_Y - 2), 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cute mini dropper ribbon/pin at top center of fruit
      ctx.fillStyle = '#e5a858';
      ctx.beginPath();
      ctx.arc(x, 8, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#9c6026';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Current waiting fruit (full opacity when ready, soft charging preview during 0.4s cooldown)
      let scale = 1;
      let alpha = 1;
      if (!ready) {
        const progress = 1 - this.dropCooldown / cfg.DROP_COOLDOWN;
        scale = 0.55 + 0.35 * progress;
        alpha = 0.36 + 0.32 * progress;
      } else if (this.dropReadyAnim < 1) {
        // Gentle elastic pop-in when cooldown finishes
        const t = this.dropReadyAnim;
        scale = 0.85 + 0.15 * Math.sin(t * Math.PI * 0.5) + 0.06 * Math.sin(t * Math.PI);
      }

      Suika.Renderer.drawFruit(ctx, {
        level: this.currentLevel,
        x,
        y: spawnY,
        angle: 0,
        scaleX: scale,
        scaleY: scale,
        expr: 'normal',
        alpha,
        shadow: ready,
      });

      ctx.restore();
    }

    _renderDangerBackdrop(ctx) {
      if (!this.world.dangerActive) return;
      const cfg = Suika.CONFIG;
      const y = cfg.DANGER_Y;
      const pulse = 0.5 + 0.5 * Math.sin(this.world.time * 14);

      ctx.save();
      const zoneGrad = ctx.createLinearGradient(0, y - 54, 0, y + 8);
      zoneGrad.addColorStop(0, `rgba(242, 58, 58, ${0.03 + pulse * 0.08})`);
      zoneGrad.addColorStop(1, `rgba(242, 58, 58, ${0.15 + pulse * 0.14})`);
      ctx.fillStyle = zoneGrad;
      ctx.fillRect(cfg.WALL_LEFT, y - 54, cfg.WALL_RIGHT - cfg.WALL_LEFT, 62);
      ctx.restore();
    }

    _renderDangerOverlay(ctx) {
      const cfg = Suika.CONFIG;
      const y = cfg.DANGER_Y;
      const active = this.world.dangerActive;

      ctx.save();

      if (active) {
        const pulse = 0.5 + 0.5 * Math.sin(this.world.time * 14);

        // Bold flashing red dashed line rendered cleanly above fruits for crystal-clear visibility
        ctx.strokeStyle = `rgba(235, 38, 48, ${0.65 + pulse * 0.35})`;
        ctx.lineWidth = 3.2;
        ctx.setLineDash([10, 7]);
        ctx.lineDashOffset = -(this.world.time * 28);
        ctx.beginPath();
        ctx.moveTo(cfg.WALL_LEFT + 2, y);
        ctx.lineTo(cfg.WALL_RIGHT - 2, y);
        ctx.stroke();
        ctx.setLineDash([]);

        // High-contrast pulsing countdown badge rendered above fruits (never occluded!)
        const remaining = Math.max(0, cfg.DANGER_COUNTDOWN - this.world.dangerTimer);
        const badgeText = `⚠️ 警戒倒计时 ${remaining.toFixed(1)}s`;
        ctx.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
        const tw = ctx.measureText(badgeText).width;
        const bw = tw + 24;
        const bh = 26;
        const bx = (cfg.WALL_LEFT + cfg.WALL_RIGHT - bw) * 0.5;
        const by = y - bh - 8;

        ctx.shadowColor = 'rgba(180, 18, 28, 0.38)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 3;
        ctx.fillStyle = `rgba(226, 36, 52, ${0.9 + pulse * 0.1})`;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 13);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = '#fff5f5';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, (cfg.WALL_LEFT + cfg.WALL_RIGHT) * 0.5, by + bh * 0.5 + 0.5);
      } else {
        // Calm subtle red dashed danger line
        ctx.strokeStyle = 'rgba(225, 76, 76, 0.52)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 7]);
        ctx.beginPath();
        ctx.moveTo(cfg.WALL_LEFT + 4, y);
        ctx.lineTo(cfg.WALL_RIGHT - 4, y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Tiny unobtrusive label on right end of danger line
        ctx.font = '700 10px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillStyle = 'rgba(205, 68, 68, 0.72)';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText('警戒线', cfg.WALL_RIGHT - 8, y - 4);
      }

      ctx.restore();
    }

    startLoop() {
      if (this._rafId != null) return;
      const cfg = Suika.CONFIG;

      const tick = (ts) => {
        if (!this._lastFrameTs) this._lastFrameTs = ts;
        const rawDt = Math.min(0.05, Math.max(0, (ts - this._lastFrameTs) / 1000));
        this._lastFrameTs = ts;

        this._accumulator += rawDt;
        let steps = 0;
        while (this._accumulator >= cfg.FIXED_DT && steps < 4) {
          this.updateFixed(cfg.FIXED_DT);
          this._accumulator -= cfg.FIXED_DT;
          steps++;
        }

        this.render();
        this._rafId = global.requestAnimationFrame(tick);
      };

      this._rafId = global.requestAnimationFrame(tick);
    }

    stopLoop() {
      if (this._rafId != null) {
        global.cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    }
  }

  Suika.SuikaGame = SuikaGame;

  function boot() {
    if (document.getElementById('gameCanvas') && !Suika.game) {
      Suika.game = new SuikaGame();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
