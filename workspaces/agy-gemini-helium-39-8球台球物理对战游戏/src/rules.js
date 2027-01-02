(function (global) {
  'use strict';

  var C = global.PoolConstants;

  function normalizeMode(mode) {
    return mode === 'ai' ? 'ai' : 'pvp';
  }

  function getOtherPlayer(playerIdx) {
    return playerIdx === 0 ? 1 : 0;
  }

  function isBallActive(ball) {
    return Boolean(ball && !ball.pocketed && !ball.sinking);
  }

  function getBallGroupSafe(ballId) {
    if (C && typeof C.getBallGroup === 'function') {
      return C.getBallGroup(ballId);
    }
    if (ballId === 0) return 'cue';
    if (ballId === 8) return 'eight';
    if (ballId >= 1 && ballId <= 7) return 'solids';
    if (ballId >= 9 && ballId <= 15) return 'stripes';
    return 'unknown';
  }

  function createGameState(mode) {
    var normMode = normalizeMode(mode);
    return {
      mode: normMode,
      currentPlayer: 0,
      players: [
        {
          name: 'P1',
          group: null,
          isAI: false,
          shots: 0,
          pocketedCount: 0,
          fouls: 0
        },
        {
          name: normMode === 'ai' ? 'AI' : 'P2',
          group: null,
          isAI: normMode === 'ai',
          shots: 0,
          pocketedCount: 0,
          fouls: 0
        }
      ],
      openTable: true,
      isBreakShot: true,
      ballInHand: false,
      kitchenOnly: false,
      gameOver: false,
      winner: null,
      winReason: '',
      turnNumber: 1,
      lastEventMessage: '开球！P1 率先击球（开放球局）',
      lastEventKind: 'info',
      pocketedOrder: []
    };
  }

  function setMode(state, mode) {
    if (!state) return state;
    var normMode = normalizeMode(mode);
    state.mode = normMode;
    if (state.players && state.players[1]) {
      state.players[1].name = normMode === 'ai' ? 'AI' : 'P2';
      state.players[1].isAI = normMode === 'ai';
    }
    return state;
  }

  function getRemainingBallsForGroup(balls, group) {
    if (!Array.isArray(balls) || (group !== 'solids' && group !== 'stripes')) {
      return [];
    }
    var ids = [];
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!isBallActive(b)) continue;
      if (getBallGroupSafe(b.id) === group) {
        ids.push(b.id);
      }
    }
    ids.sort(function (a, b) {
      return a - b;
    });
    return ids;
  }

  function getRemainingCount(state, balls, playerIdx) {
    if (!state || !state.players) return 0;
    var idx = typeof playerIdx === 'number' ? playerIdx : state.currentPlayer;
    var player = state.players[idx];
    if (!player || state.openTable || !player.group) return 0;
    return getRemainingBallsForGroup(balls, player.group).length;
  }

  function isPlayerOnEight(state, balls, playerIdx) {
    if (!state || !state.players) return false;
    var idx = typeof playerIdx === 'number' ? playerIdx : state.currentPlayer;
    var player = state.players[idx];
    if (!player || state.openTable) return false;
    if (player.group !== 'solids' && player.group !== 'stripes') return false;
    return getRemainingBallsForGroup(balls, player.group).length === 0;
  }

  function isLegalTargetBall(state, balls, ballId, playerIdx) {
    if (!state || !state.players || ballId === 0 || ballId == null) {
      return false;
    }
    var idx = typeof playerIdx === 'number' ? playerIdx : state.currentPlayer;
    var player = state.players[idx];
    if (!player) return false;

    var group = getBallGroupSafe(ballId);
    if (group !== 'solids' && group !== 'stripes' && group !== 'eight') {
      return false;
    }

    if (state.openTable) {
      return group === 'solids' || group === 'stripes';
    }

    if (isPlayerOnEight(state, balls, idx)) {
      return group === 'eight';
    }

    return group === player.group;
  }

  function buildPreShotBalls(ballsAfterShot, ballsBeforeShot, pocketedSet) {
    if (Array.isArray(ballsBeforeShot)) {
      return ballsBeforeShot;
    }
    if (!Array.isArray(ballsAfterShot)) {
      return [];
    }
    var reconstructed = new Array(ballsAfterShot.length);
    for (var i = 0; i < ballsAfterShot.length; i++) {
      var b = ballsAfterShot[i];
      var droppedThisShot = Boolean(pocketedSet[b.id]);
      reconstructed[i] = {
        id: b.id,
        pocketed: droppedThisShot ? false : Boolean(b.pocketed),
        sinking: droppedThisShot ? false : Boolean(b.sinking)
      };
    }
    return reconstructed;
  }

  function indexPocketedBefore(ballsBeforeShot) {
    var map = {};
    if (!Array.isArray(ballsBeforeShot)) return map;
    for (var i = 0; i < ballsBeforeShot.length; i++) {
      var b = ballsBeforeShot[i];
      if (b && b.pocketed) {
        map[b.id] = true;
      }
    }
    return map;
  }

  function evaluateShot(state, ballsAfterShot, shotEvents, ballsBeforeShot) {
    if (!state || state.gameOver) {
      return {
        foul: false,
        foulReason: '',
        scratch: false,
        firstHitBallId: null,
        pocketedIds: [],
        eightPocketed: false,
        assignedGroup: null,
        keepTurn: false,
        switchedTurn: false,
        gameOver: Boolean(state && state.gameOver),
        winner: state ? state.winner : null,
        winReason: state ? state.winReason : '',
        message: state ? state.lastEventMessage : '',
        kind: state ? state.lastEventKind : 'info'
      };
    }

    var shooterIdx = state.currentPlayer;
    var opponentIdx = getOtherPlayer(shooterIdx);
    var shooter = state.players[shooterIdx];
    var opponent = state.players[opponentIdx];

    var events = Array.isArray(shotEvents) ? shotEvents : [];
    var firstHitBallId = null;
    var pocketedIds = [];
    var pocketedSet = {};
    var alreadyPocketedBefore = indexPocketedBefore(ballsBeforeShot);

    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (!ev) continue;

      if (ev.type === 'ballHit' && firstHitBallId === null) {
        if (ev.a === 0 && ev.b !== 0) {
          firstHitBallId = ev.b;
        } else if (ev.b === 0 && ev.a !== 0) {
          firstHitBallId = ev.a;
        }
      } else if (ev.type === 'pocketDrop') {
        var id = ev.ball;
        if (id == null || pocketedSet[id]) continue;
        if (id !== 0 && alreadyPocketedBefore[id]) continue;
        pocketedSet[id] = true;
        pocketedIds.push(id);
      }
    }

    var scratch = Boolean(pocketedSet[0]);
    var eightPocketed = Boolean(pocketedSet[8]);
    var pocketedSolids = [];
    var pocketedStripes = [];

    for (var j = 0; j < pocketedIds.length; j++) {
      var pid = pocketedIds[j];
      if (pid === 0) continue;
      if (state.pocketedOrder.indexOf(pid) === -1) {
        state.pocketedOrder.push(pid);
      }
      var pGroup = getBallGroupSafe(pid);
      if (pGroup === 'solids') pocketedSolids.push(pid);
      else if (pGroup === 'stripes') pocketedStripes.push(pid);
    }

    var wasBreakShot = Boolean(state.isBreakShot);
    var wasOpenTable = Boolean(state.openTable);
    var shooterGroupBefore = shooter.group;
    var preShotBalls = buildPreShotBalls(ballsAfterShot, ballsBeforeShot, pocketedSet);
    var wasOnEight = isPlayerOnEight(state, preShotBalls, shooterIdx);

    // First-contact foul validation
    var hitFoul = false;
    var hitFoulReason = '';
    if (firstHitBallId === null) {
      hitFoul = true;
      hitFoulReason = '未击中任何球，犯规！';
    } else if (wasOpenTable) {
      if (firstHitBallId === 8) {
        hitFoul = true;
        hitFoulReason = '开放球局不能先碰黑 8！';
      }
    } else if (wasOnEight) {
      if (firstHitBallId !== 8) {
        hitFoul = true;
        hitFoulReason = '当前必须先击中黑 8！';
      }
    } else {
      var firstHitGroup = getBallGroupSafe(firstHitBallId);
      if (firstHitBallId === 8) {
        hitFoul = true;
        hitFoulReason = '尚有己方球未清空，不能先碰黑 8！';
      } else if (firstHitGroup !== shooterGroupBefore) {
        hitFoul = true;
        hitFoulReason = '未先击中己方花色球！';
      }
    }

    var foul = scratch || hitFoul;
    var foulReason = '';
    if (scratch) {
      foulReason = '母球洗袋！进入自由球';
    } else if (hitFoul) {
      foulReason = hitFoulReason;
    }

    shooter.shots += 1;
    state.isBreakShot = false;

    var assignedGroup = null;
    var keepTurn = false;
    var switchedTurn = false;
    var gameOver = false;
    var winner = null;
    var winReason = '';
    var message = '';
    var kind = 'info';

    // 1) Immediate 8-ball win/loss checks
    if (eightPocketed) {
      gameOver = true;
      state.gameOver = true;
      state.ballInHand = false;
      state.kitchenOnly = false;

      if (!wasOnEight) {
        if (foul) shooter.fouls += 1;
        winner = opponentIdx;
        winReason = wasBreakShot ? '开球误进黑 8，判负！' : '提前误进黑 8，判负！';
        message = shooter.name + ' ' + winReason + ' ' + opponent.name + ' 获胜！';
        kind = 'win';
      } else if (foul) {
        shooter.fouls += 1;
        winner = opponentIdx;
        winReason = scratch ? '黑 8 进袋同时洗袋，判负！' : '黑 8 进袋同时犯规，判负！';
        message = shooter.name + ' ' + winReason + ' ' + opponent.name + ' 获胜！';
        kind = 'win';
      } else {
        shooter.pocketedCount += 1;
        winner = shooterIdx;
        winReason = '清空己方花色后打进黑 8，获胜！';
        message = shooter.name + ' ' + winReason;
        kind = 'win';
      }

      state.winner = winner;
      state.winReason = winReason;
      state.lastEventMessage = message;
      state.lastEventKind = kind;

      return {
        foul: foul,
        foulReason: foulReason,
        scratch: scratch,
        firstHitBallId: firstHitBallId,
        pocketedIds: pocketedIds,
        eightPocketed: true,
        assignedGroup: null,
        keepTurn: false,
        switchedTurn: false,
        gameOver: true,
        winner: winner,
        winReason: winReason,
        message: message,
        kind: kind
      };
    }

    // 2) Non-game-over foul -> Ball-in-Hand for opponent
    if (foul) {
      shooter.fouls += 1;
      state.ballInHand = true;
      state.kitchenOnly = false;
      state.currentPlayer = opponentIdx;
      state.turnNumber += 1;
      keepTurn = false;
      switchedTurn = true;
      kind = 'foul';
      message = scratch
        ? (shooter.name + ' 母球洗袋！' + opponent.name + ' 获得自由球')
        : (shooter.name + ' ' + foulReason + '（' + opponent.name + ' 获得自由球）');
    } else {
      // 3) Legal shot without 8-ball drop
      state.ballInHand = false;
      state.kitchenOnly = false;

      if (wasOpenTable) {
        var hasSolids = pocketedSolids.length > 0;
        var hasStripes = pocketedStripes.length > 0;

        if (hasSolids && !hasStripes) {
          shooter.group = 'solids';
          opponent.group = 'stripes';
          state.openTable = false;
          assignedGroup = 'solids';
          keepTurn = true;
          shooter.pocketedCount += pocketedSolids.length;
          kind = 'group';
          message = (wasBreakShot ? '开球定花色！' : '定花色！')
            + shooter.name + ' 为全色球（1–7），'
            + opponent.name + ' 为花色球（9–15）';
        } else if (hasStripes && !hasSolids) {
          shooter.group = 'stripes';
          opponent.group = 'solids';
          state.openTable = false;
          assignedGroup = 'stripes';
          keepTurn = true;
          shooter.pocketedCount += pocketedStripes.length;
          kind = 'group';
          message = (wasBreakShot ? '开球定花色！' : '定花色！')
            + shooter.name + ' 为花色球（9–15），'
            + opponent.name + ' 为全色球（1–7）';
        } else if (hasSolids && hasStripes) {
          // Mixed group drop keeps table open; shooter continues
          keepTurn = true;
          shooter.pocketedCount += pocketedSolids.length + pocketedStripes.length;
          kind = 'good';
          message = (wasBreakShot ? '开球' : '击球')
            + '同时打进全色与花色球，保持开放球局！'
            + shooter.name + ' 继续击球';
        } else {
          keepTurn = false;
          switchedTurn = true;
          state.currentPlayer = opponentIdx;
          state.turnNumber += 1;
          kind = 'info';
          message = (wasBreakShot ? '开球未进球，' : '未进球，')
            + '轮到 ' + opponent.name + ' 击球（开放球局）';
        }
      } else {
        var ownPocketed = shooterGroupBefore === 'solids' ? pocketedSolids : pocketedStripes;
        var oppPocketed = shooterGroupBefore === 'solids' ? pocketedStripes : pocketedSolids;

        if (ownPocketed.length > 0) {
          keepTurn = true;
          shooter.pocketedCount += ownPocketed.length;
          kind = 'good';
          var nowOnEight = isPlayerOnEight(state, ballsAfterShot, shooterIdx);
          if (nowOnEight) {
            message = shooter.name + ' 打进 ' + ownPocketed.join('、') + ' 号球，已清空己方花色！请击打黑 8';
          } else {
            message = shooter.name + ' 打进 ' + ownPocketed.join('、') + ' 号球，继续击球！';
          }
        } else {
          keepTurn = false;
          switchedTurn = true;
          state.currentPlayer = opponentIdx;
          state.turnNumber += 1;
          kind = 'info';
          if (oppPocketed.length > 0) {
            message = shooter.name + ' 误进对方 ' + oppPocketed.join('、') + ' 号球，轮到 ' + opponent.name + ' 击球';
          } else {
            message = '未进球，轮到 ' + opponent.name + ' 击球';
          }
        }
      }
    }

    state.lastEventMessage = message;
    state.lastEventKind = kind;

    return {
      foul: foul,
      foulReason: foulReason,
      scratch: scratch,
      firstHitBallId: firstHitBallId,
      pocketedIds: pocketedIds,
      eightPocketed: false,
      assignedGroup: assignedGroup,
      keepTurn: keepTurn,
      switchedTurn: switchedTurn,
      gameOver: gameOver,
      winner: winner,
      winReason: winReason,
      message: message,
      kind: kind
    };
  }

  function getScoreboardSnapshot(state, balls) {
    if (!state) return null;
    var players = [];
    for (var i = 0; i < state.players.length; i++) {
      var p = state.players[i];
      var remainingIds = getRemainingBallsForGroup(balls, p.group);
      var onEight = isPlayerOnEight(state, balls, i);
      players.push({
        index: i,
        name: p.name,
        group: p.group,
        isAI: Boolean(p.isAI),
        isCurrent: !state.gameOver && state.currentPlayer === i,
        shots: p.shots,
        pocketedCount: p.pocketedCount,
        fouls: p.fouls,
        remainingIds: remainingIds,
        remainingCount: remainingIds.length,
        onEight: onEight
      });
    }
    return {
      mode: state.mode,
      currentPlayer: state.currentPlayer,
      openTable: Boolean(state.openTable),
      isBreakShot: Boolean(state.isBreakShot),
      ballInHand: Boolean(state.ballInHand),
      kitchenOnly: Boolean(state.kitchenOnly),
      gameOver: Boolean(state.gameOver),
      winner: state.winner,
      winReason: state.winReason,
      turnNumber: state.turnNumber,
      lastEventMessage: state.lastEventMessage,
      lastEventKind: state.lastEventKind,
      pocketedOrder: state.pocketedOrder.slice(),
      players: players
    };
  }

  global.PoolRules = {
    createGameState: createGameState,
    setMode: setMode,
    isPlayerOnEight: isPlayerOnEight,
    isLegalTargetBall: isLegalTargetBall,
    getRemainingBallsForGroup: getRemainingBallsForGroup,
    getRemainingCount: getRemainingCount,
    evaluateShot: evaluateShot,
    getScoreboardSnapshot: getScoreboardSnapshot
  };
})(typeof window !== 'undefined' ? window : globalThis);
