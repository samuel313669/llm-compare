// ============================================================================
// Pro 8-Ball Pool — HUD, Scoreboard, Remaining Ball Icons, Chute & Modal UI
// ============================================================================

class PoolHUD {
  constructor(handlers) {
    this.handlers = handlers || {};

    this.dom = {
      p1Card: document.getElementById('p1Card'),
      p1Name: document.getElementById('p1Name'),
      p1Group: document.getElementById('p1Group'),
      p1Balls: document.getElementById('p1Balls'),
      p2Card: document.getElementById('p2Card'),
      p2Name: document.getElementById('p2Name'),
      p2Group: document.getElementById('p2Group'),
      p2Balls: document.getElementById('p2Balls'),
      btnModePvp: document.getElementById('btnModePvp'),
      btnModeAi: document.getElementById('btnModeAi'),
      btnAssist: document.getElementById('btnAssist'),
      btnSound: document.getElementById('btnSound'),
      btnRestart: document.getElementById('btnRestart'),
      statusToast: document.getElementById('statusToast'),
      chuteBalls: document.getElementById('chuteBalls'),
      gameOverModal: document.getElementById('gameOverModal'),
      modalTitle: document.getElementById('modalTitle'),
      modalDesc: document.getElementById('modalDesc'),
      btnPlayAgain: document.getElementById('btnPlayAgain'),
      powerFill: document.getElementById('powerFill'),
      powerText: document.getElementById('powerText'),
    };

    this._playerCards = [
      {
        card: this.dom.p1Card,
        name: this.dom.p1Name,
        group: this.dom.p1Group,
        balls: this.dom.p1Balls,
      },
      {
        card: this.dom.p2Card,
        name: this.dom.p2Name,
        group: this.dom.p2Group,
        balls: this.dom.p2Balls,
      },
    ];

    // Group ball ID lists & signature caches to avoid redundant DOM rebuilds during 60fps loops
    this._solidIds = [1, 2, 3, 4, 5, 6, 7];
    this._stripeIds = [9, 10, 11, 12, 13, 14, 15];
    this._playerRackSig = [null, null];
    this._chuteSig = null;
    this._lastPowerKey = -1;
    this._lastPowerPct = -1;
    this._toastTimer = null;

    this._bindEvents();
  }

  _bindEvents() {
    const d = this.dom;
    if (d.btnModePvp) {
      d.btnModePvp.addEventListener('click', () => {
        if (this.handlers.onModeChange) this.handlers.onModeChange('pvp');
      });
    }
    if (d.btnModeAi) {
      d.btnModeAi.addEventListener('click', () => {
        if (this.handlers.onModeChange) this.handlers.onModeChange('ai');
      });
    }
    if (d.btnAssist) {
      d.btnAssist.addEventListener('click', () => {
        if (this.handlers.onToggleAssist) this.handlers.onToggleAssist();
      });
    }
    if (d.btnSound) {
      d.btnSound.addEventListener('click', () => {
        if (this.handlers.onToggleSound) this.handlers.onToggleSound();
      });
    }
    if (d.btnRestart) {
      d.btnRestart.addEventListener('click', () => {
        if (this.handlers.onRestart) this.handlers.onRestart();
      });
    }
    if (d.btnPlayAgain) {
      d.btnPlayAgain.addEventListener('click', () => {
        if (this.handlers.onRestart) this.handlers.onRestart();
      });
    }
  }

  /**
   * Builds a miniature billiard ball icon element styled to match BALL_SPECS.
   */
  createMiniBallEl(ballId, isPocketed, isEightTarget) {
    const spec = BALL_SPECS[ballId];
    const el = document.createElement('span');
    el.className = 'mini-ball';
    el.dataset.ballId = String(ballId);

    if (spec) {
      if (spec.type === 'stripe') {
        el.classList.add('stripe-ball');
        el.style.setProperty('--ball-color', spec.color);
      } else {
        el.style.background = spec.color;
      }

      let typeDesc = '号球';
      if (spec.type === 'solid') typeDesc = '号全色球';
      else if (spec.type === 'stripe') typeDesc = '号花色球';
      else if (spec.type === 'eight') typeDesc = '号黑球';

      if (isEightTarget) {
        el.title = `${ballId} ${typeDesc}（决胜目标球）`;
      } else if (isPocketed) {
        el.title = `${ballId} ${typeDesc}（已进袋）`;
      } else {
        el.title = `${ballId} ${typeDesc}`;
      }
    } else {
      el.title = `${ballId} 号球`;
    }

    if (isPocketed) {
      el.classList.add('pocketed');
    }
    if (isEightTarget) {
      el.classList.add('eight-target');
    }

    const num = document.createElement('span');
    num.className = 'mini-num';
    num.textContent = spec && spec.label ? spec.label : String(ballId);
    if (ballId >= 10) {
      num.style.fontSize = '8px';
      num.style.letterSpacing = '-0.4px';
    }
    el.appendChild(num);

    return el;
  }

  /**
   * Synchronizes the entire HUD (scoreboard, remaining ball racks, drop chute,
   * and toolbar states) with the current rules snapshot and ball states.
   */
  render(rulesSnapshot, balls, pocketedOrder, opts) {
    const rules = rulesSnapshot || {};
    const options = opts || {};
    const phase = options.phase !== undefined ? options.phase : (rules.phase || '');
    const currentPlayer = typeof rules.currentPlayer === 'number' ? rules.currentPlayer : 0;
    const players = Array.isArray(rules.players) ? rules.players : [];
    const mode = rules.mode || 'pvp';

    // Build fast O(1) lookup table for active balls by ID (0..15)
    const activeById = new Array(16).fill(false);
    if (Array.isArray(balls)) {
      for (let k = 0; k < balls.length; k++) {
        const b = balls[k];
        if (b && b.id >= 0 && b.id <= 15 && b.state === 'active') {
          activeById[b.id] = true;
        }
      }
    }

    // 1. Update player cards (active highlight, name, group badge, remaining ball rack)
    for (let i = 0; i < 2; i++) {
      const slot = this._playerCards[i];
      const player = players[i] || {
        name: i === 0 ? '玩家 1 (P1)' : (mode === 'ai' ? 'AI 对手' : '玩家 2 (P2)'),
        group: null,
      };

      if (slot.card) {
        slot.card.classList.toggle('active', currentPlayer === i && phase !== 'game_over');
      }

      if (slot.name && slot.name.textContent !== player.name) {
        slot.name.textContent = player.name;
      }

      const group = player.group || null;
      if (group === null) {
        this._setBadge(slot.group, '未定花色', 'group-badge');
        if (this._playerRackSig[i] !== 'open' && slot.balls) {
          this._playerRackSig[i] = 'open';
          slot.balls.textContent = '';
          const hint = document.createElement('span');
          hint.textContent = '开球/进球定花色';
          hint.style.fontSize = '11px';
          hint.style.color = 'var(--text-muted)';
          hint.style.letterSpacing = '0.2px';
          slot.balls.appendChild(hint);
        }
      } else {
        const groupIds = group === 'solid' ? this._solidIds : this._stripeIds;
        let remaining = 0;
        let mask = 0;
        for (let j = 0; j < groupIds.length; j++) {
          if (activeById[groupIds[j]]) {
            remaining++;
            mask |= (1 << j);
          }
        }

        if (remaining > 0) {
          const badgeText = group === 'solid' ? '全色 (1-7)' : '花色 (9-15)';
          this._setBadge(slot.group, badgeText, 'group-badge ' + group);

          const sig = group + ':' + mask;
          if (this._playerRackSig[i] !== sig && slot.balls) {
            this._playerRackSig[i] = sig;
            const frag = document.createDocumentFragment();
            for (let j = 0; j < groupIds.length; j++) {
              const id = groupIds[j];
              frag.appendChild(this.createMiniBallEl(id, !activeById[id], false));
            }
            slot.balls.textContent = '';
            slot.balls.appendChild(frag);
          }
        } else {
          // Cleared group — now targeting Black 8 to win!
          this._setBadge(slot.group, '进攻黑 8!', 'group-badge eight');

          const sig = 'eight';
          if (this._playerRackSig[i] !== sig && slot.balls) {
            this._playerRackSig[i] = sig;
            const frag = document.createDocumentFragment();
            frag.appendChild(this.createMiniBallEl(8, false, true));
            const label = document.createElement('span');
            label.textContent = '击打黑 8 获胜';
            label.style.fontSize = '11px';
            label.style.fontWeight = '700';
            label.style.color = 'var(--gold)';
            label.style.letterSpacing = '0.2px';
            frag.appendChild(label);
            slot.balls.textContent = '';
            slot.balls.appendChild(frag);
          }
        }
      }
    }

    // 2. Update drop-chute tray (落球槽) in exact pocketedOrder for object balls (id !== 0)
    const chuteEl = this.dom.chuteBalls;
    if (chuteEl) {
      const objectIds = [];
      if (Array.isArray(pocketedOrder)) {
        for (let k = 0; k < pocketedOrder.length; k++) {
          const id = pocketedOrder[k];
          if (id >= 1 && id <= 15) {
            objectIds.push(id);
          }
        }
      }

      const chuteSig = objectIds.length > 0 ? objectIds.join(',') : 'empty';
      if (chuteSig !== this._chuteSig) {
        this._chuteSig = chuteSig;
        chuteEl.textContent = '';
        if (objectIds.length === 0) {
          const emptyHint = document.createElement('span');
          emptyHint.textContent = '暂无进袋球';
          emptyHint.style.fontSize = '11px';
          emptyHint.style.color = 'var(--text-muted)';
          emptyHint.style.opacity = '0.72';
          chuteEl.appendChild(emptyHint);
        } else {
          const frag = document.createDocumentFragment();
          for (let k = 0; k < objectIds.length; k++) {
            frag.appendChild(this.createMiniBallEl(objectIds[k], false, false));
          }
          chuteEl.appendChild(frag);
          if (chuteEl.parentElement) {
            chuteEl.parentElement.scrollLeft = chuteEl.parentElement.scrollWidth;
          }
        }
      }
    }

    // 3. Update toolbar buttons
    const d = this.dom;
    if (d.btnModePvp) {
      d.btnModePvp.classList.toggle('active', mode === 'pvp');
    }
    if (d.btnModeAi) {
      d.btnModeAi.classList.toggle('active', mode === 'ai');
    }

    if (d.btnAssist && options.assistEnabled !== undefined) {
      const assistOn = !!options.assistEnabled;
      const assistText = assistOn ? '辅助线: 开' : '辅助线: 关';
      if (d.btnAssist.textContent !== assistText) d.btnAssist.textContent = assistText;
      d.btnAssist.classList.toggle('active', assistOn);
      d.btnAssist.classList.toggle('off', !assistOn);
    }

    if (d.btnSound && options.soundEnabled !== undefined) {
      const soundOn = !!options.soundEnabled;
      const soundText = soundOn ? '音效: 开' : '音效: 关';
      if (d.btnSound.textContent !== soundText) d.btnSound.textContent = soundText;
      d.btnSound.classList.toggle('active', soundOn);
      d.btnSound.classList.toggle('off', !soundOn);
    }
  }

  _setBadge(el, text, className) {
    if (!el) return;
    if (el.textContent !== text) el.textContent = text;
    if (el.className !== className) el.className = className;
  }

  /**
   * Shows the floating status banner inside the table stage.
   * Pass durationMs === 0 for a persistent message (e.g., Ball-in-Hand prompt).
   */
  showToast(msg, isFoul, durationMs) {
    const el = this.dom.statusToast;
    if (!el) return;

    if (this._toastTimer !== null) {
      clearTimeout(this._toastTimer);
      this._toastTimer = null;
    }

    if (!msg) {
      el.classList.remove('visible');
      return;
    }

    el.textContent = msg;
    el.classList.toggle('foul', !!isFoul);
    el.classList.add('visible');

    const dur = durationMs === undefined ? 2600 : durationMs;
    if (dur > 0) {
      this._toastTimer = setTimeout(() => {
        this._toastTimer = null;
        if (this.dom.statusToast) {
          this.dom.statusToast.classList.remove('visible');
        }
      }, dur);
    }
  }

  hideToast() {
    if (this._toastTimer !== null) {
      clearTimeout(this._toastTimer);
      this._toastTimer = null;
    }
    if (this.dom.statusToast) {
      this.dom.statusToast.classList.remove('visible');
    }
  }

  /**
   * Updates the bottom shot power meter (used for both human drag & AI charge).
   */
  setPower(power01) {
    const clamped = Number.isFinite(power01)
      ? Math.max(0, Math.min(1, power01))
      : 0;
    const key = Math.round(clamped * 200);
    if (key === this._lastPowerKey) return;
    this._lastPowerKey = key;

    if (this.dom.powerFill) {
      this.dom.powerFill.style.width = (clamped * 100).toFixed(1) + '%';
    }
    const pct = Math.round(clamped * 100);
    if (pct !== this._lastPowerPct) {
      this._lastPowerPct = pct;
      if (this.dom.powerText) {
        this.dom.powerText.textContent = '力度 ' + pct + '%';
      }
    }
  }

  showGameOver(winnerName, reason) {
    const d = this.dom;
    if (d.modalTitle) {
      const titleText = winnerName
        ? (/获胜/.test(winnerName) ? winnerName : `${winnerName} 获胜！`)
        : '比赛结束';
      d.modalTitle.textContent = titleText;
    }
    if (d.modalDesc) {
      d.modalDesc.textContent = reason || '';
    }
    if (d.gameOverModal) {
      d.gameOverModal.classList.add('open');
    }
  }

  hideGameOver() {
    if (this.dom.gameOverModal) {
      this.dom.gameOverModal.classList.remove('open');
    }
  }
}
