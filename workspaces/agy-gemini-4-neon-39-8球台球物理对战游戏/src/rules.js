// ============================================================================
// Pro 8-Ball Pool — Regulation 8-Ball Rules Engine
// ============================================================================

class PoolRulesEngine {
  constructor() {
    this.reset('pvp');
  }

  /**
   * Resets match state for a new game in 'pvp' or 'ai' mode.
   * @param {'pvp'|'ai'} [mode='pvp']
   */
  reset(mode) {
    this.mode = mode === 'ai' ? 'ai' : 'pvp';
    this.currentPlayer = 0;
    this.players = [
      { id: 0, name: '玩家 1 (P1)', group: null, isAI: false },
      {
        id: 1,
        name: this.mode === 'ai' ? 'AI 大师' : '玩家 2 (P2)',
        group: null,
        isAI: this.mode === 'ai',
      },
    ];
    this.tableOpen = true;
    this.isBreakShot = true;
    this.winner = null;
    this.winReason = '';
    this.shotNumber = 0;
  }

  getPlayer(idx) {
    return this.players[idx];
  }

  getCurrentPlayer() {
    return this.players[this.currentPlayer];
  }

  isCurrentPlayerAI() {
    return Boolean(this.players[this.currentPlayer].isAI);
  }

  /**
   * Returns active object balls remaining for a player's assigned group
   * (or all active non-cue, non-8 object balls if group is unassigned).
   * @param {Array} balls
   * @param {number} [playerIdx=this.currentPlayer]
   * @returns {Array}
   */
  getRemainingGroupBalls(balls, playerIdx) {
    const idx = playerIdx === undefined ? this.currentPlayer : playerIdx;
    const player = this.players[idx];
    const group = player ? player.group : null;
    const list = balls || [];
    const result = [];

    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b || b.state !== 'active') continue;
      if (group === null) {
        if (b.id !== 0 && b.id !== 8) {
          result.push(b);
        }
      } else if (group === 'solid') {
        if (b.id >= 1 && b.id <= 7) {
          result.push(b);
        }
      } else if (group === 'stripe') {
        if (b.id >= 9 && b.id <= 15) {
          result.push(b);
        }
      }
    }

    return result;
  }

  /**
   * Returns true iff the player has an assigned group and has cleared all balls of that group.
   * @param {Array} balls
   * @param {number} [playerIdx=this.currentPlayer]
   * @returns {boolean}
   */
  isOnEightBall(balls, playerIdx) {
    const idx = playerIdx === undefined ? this.currentPlayer : playerIdx;
    const player = this.players[idx];
    if (!player || player.group === null) {
      return false;
    }
    return this.getRemainingGroupBalls(balls, idx).length === 0;
  }

  /**
   * Computes the set of legal first-contact ball IDs for the specified player.
   * @param {Array} balls
   * @param {number} [playerIdx=this.currentPlayer]
   * @returns {Set<number>}
   */
  getLegalTargetIds(balls, playerIdx) {
    const idx = playerIdx === undefined ? this.currentPlayer : playerIdx;
    const list = balls || [];
    const ids = new Set();

    if (this.tableOpen) {
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (b && b.state === 'active' && b.id !== 0 && b.id !== 8) {
          ids.add(b.id);
        }
      }
      if (ids.size === 0) {
        ids.add(8);
      }
      return ids;
    }

    if (this.isOnEightBall(list, idx)) {
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (b && b.state === 'active' && b.id === 8) {
          ids.add(8);
          break;
        }
      }
      return ids;
    }

    const remaining = this.getRemainingGroupBalls(list, idx);
    for (let i = 0; i < remaining.length; i++) {
      ids.add(remaining[i].id);
    }
    return ids;
  }

  /**
   * Captures a pre-shot snapshot so edge cases (e.g. pocketing last group ball
   * and the 8-ball on the same shot) are judged accurately.
   * @param {Array} balls
   */
  createShotTracker(balls) {
    return {
      shooter: this.currentPlayer,
      firstCueContact: null,
      pocketedBalls: [],
      preShotLegalTargets: this.getLegalTargetIds(balls, this.currentPlayer),
      wasOnEightBeforeShot: this.isOnEightBall(balls, this.currentPlayer),
      wasOpenBeforeShot: this.tableOpen,
      wasBreakShot: this.isBreakShot,
    };
  }

  /**
   * Evaluates a completed shot after all balls have come to rest.
   * Updates internal rules state and returns a structured outcome descriptor.
   * @param {Array} balls
   * @param {Object} shotTracker
   */
  evaluateShot(balls, shotTracker) {
    const shooter = shotTracker.shooter;
    const opponent = 1 - shooter;
    const shooterName = this.players[shooter].name;
    const opponentName = this.players[opponent].name;
    const pocketed = shotTracker.pocketedBalls || [];

    const cueScratched = pocketed.includes(0);
    const eightPocketed = pocketed.includes(8);
    const solidsPocketed = pocketed.filter((id) => id >= 1 && id <= 7);
    const stripesPocketed = pocketed.filter((id) => id >= 9 && id <= 15);
    const objectPocketed = pocketed.filter((id) => id !== 0 && id !== 8);
    const firstHit = shotTracker.firstCueContact;

    this.shotNumber += 1;
    this.isBreakShot = false;

    // ------------------------------------------------------------------------
    // Priority 1 — 8-ball pocketed
    // ------------------------------------------------------------------------
    if (eightPocketed) {
      let winner;
      let winReason;

      if (!shotTracker.wasOnEightBeforeShot) {
        winner = opponent;
        winReason = `${shooterName} 提前误进黑 8，${opponentName} 获胜！`;
      } else if (cueScratched) {
        winner = opponent;
        winReason = `${shooterName} 打进黑 8 时母球洗袋犯规，${opponentName} 获胜！`;
      } else if (firstHit !== 8) {
        winner = opponent;
        winReason = `${shooterName} 击打黑 8 犯规，${opponentName} 获胜！`;
      } else {
        winner = shooter;
        winReason = `${shooterName} 清台后精准打进黑 8，赢得比赛！`;
      }

      this.winner = winner;
      this.winReason = winReason;

      return {
        outcome: 'game_over',
        winner,
        winReason,
        foul: winner !== shooter,
        ballInHand: false,
        nextPlayer: shooter,
        assignedGroup: null,
        message: winReason,
      };
    }

    // ------------------------------------------------------------------------
    // Priority 2 — Fouls (when 8-ball is not pocketed)
    // ------------------------------------------------------------------------
    const preShotTargets = shotTracker.preShotLegalTargets;
    const hitLegalTarget =
      firstHit !== null &&
      firstHit !== undefined &&
      (preShotTargets instanceof Set
        ? preShotTargets.has(firstHit)
        : Array.isArray(preShotTargets)
          ? preShotTargets.includes(firstHit)
          : false);

    let foulReason = null;
    if (cueScratched) {
      foulReason = '母球洗袋犯规';
    } else if (firstHit === null || firstHit === undefined) {
      foulReason = '空杆未击中球犯规';
    } else if (!hitLegalTarget) {
      foulReason = '未先击中己方目标球犯规';
    }

    if (foulReason !== null) {
      this.currentPlayer = opponent;
      // Table open status intentionally remains unchanged on foul.
      return {
        outcome: 'foul',
        foul: true,
        foulReason,
        ballInHand: true,
        nextPlayer: opponent,
        assignedGroup: null,
        message: `${foulReason}！${opponentName} 获得自由球摆放权`,
      };
    }

    // ------------------------------------------------------------------------
    // Priority 3 — Legal shot (no foul, no 8-ball)
    // ------------------------------------------------------------------------

    // Open table group assignment
    if (this.tableOpen && objectPocketed.length > 0) {
      let assigned;
      if (solidsPocketed.length > 0 && stripesPocketed.length === 0) {
        assigned = 'solid';
      } else if (stripesPocketed.length > 0 && solidsPocketed.length === 0) {
        assigned = 'stripe';
      } else {
        assigned = objectPocketed[0] <= 7 ? 'solid' : 'stripe';
      }

      this.players[shooter].group = assigned;
      this.players[opponent].group = assigned === 'solid' ? 'stripe' : 'solid';
      this.tableOpen = false;
      this.currentPlayer = shooter;

      const groupLabel = assigned === 'solid' ? '全色球 (1-7)' : '花色球 (9-15)';
      const message = this.isOnEightBall(balls, shooter)
        ? `${shooterName} 定花色为${groupLabel}并已清台，下一杆进攻黑 8！`
        : `${shooterName} 定花色为${groupLabel}，继续击球！`;

      return {
        outcome: 'continue',
        foul: false,
        ballInHand: false,
        nextPlayer: shooter,
        assignedGroup: assigned,
        message,
      };
    }

    // Assigned table — check if shooter pocketed any ball from their own group
    if (!this.tableOpen) {
      const ownPocketed =
        this.players[shooter].group === 'solid' ? solidsPocketed : stripesPocketed;

      if (ownPocketed.length > 0) {
        this.currentPlayer = shooter;
        const message = this.isOnEightBall(balls, shooter)
          ? `${shooterName} 已清完己方花色，下一杆进攻黑 8！`
          : `好球！${shooterName} 连续进球，继续击球`;

        return {
          outcome: 'continue',
          foul: false,
          ballInHand: false,
          nextPlayer: shooter,
          assignedGroup: null,
          message,
        };
      }
    }

    // No legal target ball pocketed — switch turn to opponent
    this.currentPlayer = opponent;
    return {
      outcome: 'switch',
      foul: false,
      ballInHand: false,
      nextPlayer: opponent,
      assignedGroup: null,
      message: `轮到 ${opponentName} 击球`,
    };
  }

  /**
   * Returns a plain serializable copy of rules state for UI and testing.
   */
  getSnapshot() {
    return {
      mode: this.mode,
      currentPlayer: this.currentPlayer,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        group: p.group,
        isAI: p.isAI,
      })),
      tableOpen: this.tableOpen,
      isBreakShot: this.isBreakShot,
      winner: this.winner,
      winReason: this.winReason,
      shotNumber: this.shotNumber,
    };
  }
}
