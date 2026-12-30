/* ZenGo 对局会话：预设、变化树、模式与公共 API */
(function (root) {
  'use strict';

  const Z = root.ZenGo;
  const Game = root.ZenGoGame;
  const SGF = root.ZenGoSGF;

  let game = Game.createGame(13, 7.5);
  let mode = 'pvp';
  let lastSearch = null;
  let tierLevel = 1;
  let treeRoot = SGF.createRoot(13, 7.5);
  let currentNode = treeRoot;
  let trend = [];
  let soundOn = true;
  let aiPaused = false;
  let aiSpeed = 6;
  let thinking = false;

  function opponent(c) { return c === 1 ? 2 : 1; }

  function recordTrend() {
    const inf = root.ZenGoHeatmap
      ? root.ZenGoHeatmap.computeInfluence(game.board, game.size, game.komi)
      : { winrateEst: 0.5, leadBlack: 0 };
    trend.push({
      move: game.moveNum,
      winrate: inf.winrateEst,
      lead: inf.leadBlack,
    });
    if (trend.length > 240) trend.shift();
  }

  function snapshot() {
    const groups = Z.GoEngine.collectGroups(game.board, game.size);
    let atariGroups = 0;
    for (let i = 0; i < groups.length; i++) {
      if (groups[i].libertyCount === 1 || groups[i].libertyCount === 2) atariGroups++;
    }
    let evalInfo = { winrate: 0.5, lead: 0 };
    if (root.ZenGoHeatmap) {
      const inf = root.ZenGoHeatmap.computeInfluence(game.board, game.size, game.komi);
      evalInfo = { winrate: inf.winrateEst, lead: inf.leadBlack, blackEst: inf.blackEst, whiteEst: inf.whiteEst };
    } else if (root.ZenGoAI) {
      const inf = root.ZenGoAI.influenceEval(game.board, game.size, game.komi);
      evalInfo = { winrate: inf.winrateBlack, lead: inf.leadBlack };
    }
    return {
      size: game.size,
      moveNum: game.moveNum,
      toPlay: game.toPlay,
      koPoint: game.koPoint,
      lastMove: game.lastMove,
      captures: { black: game.captures[1], white: game.captures[2] },
      komi: game.komi,
      scoring: game.scoring,
      mode: mode,
      boardArray: Array.from(game.board),
      boardTyped: game.board,
      eval: evalInfo,
      atariGroups: atariGroups,
      candidates: lastSearch && lastSearch.candidates ? lastSearch.candidates : [],
      winrateBlack: lastSearch ? lastSearch.winrateBlack : evalInfo.winrate,
      dead: Array.from(game.dead),
      currentNodeId: currentNode.id,
    };
  }

  function resetTree(size, komi) {
    treeRoot = SGF.createRoot(size, komi);
    currentNode = treeRoot;
  }

  function startBlank(size) {
    const sz = size || game.size || 13;
    game = Game.createGame(sz, game.komi);
    lastSearch = null;
    trend = [];
    resetTree(sz, game.komi);
    recordTrend();
    if (root.ZenGoUI && root.ZenGoUI.onGameReset) root.ZenGoUI.onGameReset();
    return snapshot();
  }

  function findChild(node, color, pos) {
    for (let i = 0; i < node.children.length; i++) {
      const ch = node.children[i];
      if (ch.move && ch.move.color === color && ch.move.pos === pos) return ch;
    }
    return null;
  }

  function applyNodeMove(node) {
    if (!node.move) return { ok: true };
    if (node.move.pass || node.move.pos < 0) return Game.passMove(game);
    return Game.playPos(game, node.move.pos);
  }

  function rebuildTo(node) {
    const path = [];
    let n = node;
    while (n && n.parent) {
      path.push(n);
      n = n.parent;
    }
    path.reverse();
    game = Game.createGame(game.size, game.komi);
    lastSearch = null;
    trend = [];
    recordTrend();
    for (let i = 0; i < path.length; i++) {
      const r = applyNodeMove(path[i]);
      if (!r.ok) break;
      recordTrend();
    }
    currentNode = node;
    game.scoring = false;
    if (game.passes >= 2) game.scoring = true;
  }

  function afterMove(result, comment) {
    const tags = [];
    if (result.captured && result.captured.length) tags.push('capture');
    if (result.koPoint >= 0) tags.push('ko');
    if (result.pass) tags.push('pass');
    const existing = findChild(currentNode, result.color, result.pass ? -1 : result.pos);
    if (existing) currentNode = existing;
    else {
      currentNode = SGF.appendMove(currentNode, result.color, result.pass ? -1 : result.pos, game.size, {
        comment: comment || '',
        captured: result.captured,
        ko: result.koPoint >= 0,
        tags: tags,
      });
    }
    if (result.captured && result.captured.length) {
      currentNode.comment = currentNode.comment || ('提子 ' + result.captured.length + ' 枚');
      currentNode.props.C = [currentNode.comment];
    }
    if (result.koPoint >= 0) {
      currentNode.tags = currentNode.tags || [];
      if (currentNode.tags.indexOf('ko') < 0) currentNode.tags.push('ko');
      currentNode.comment = (currentNode.comment ? currentNode.comment + ' · ' : '') + '劫争';
      currentNode.props.C = [currentNode.comment];
    }
    recordTrend();
    if (root.ZenGoUI && root.ZenGoUI.onMove) root.ZenGoUI.onMove(result);
  }

  function playPosInternal(pos) {
    const color = game.toPlay;
    const r = Game.playPos(game, pos);
    if (!r.ok) return r;
    r.color = color;
    r.pos = pos;
    afterMove(r);
    return r;
  }

  function playCoord(coord) {
    const pos = Z.coordToPosSized(coord, game.size);
    if (pos < 0) return false;
    return !!playPosInternal(pos).ok;
  }

  function passMove() {
    const color = game.toPlay;
    const r = Game.passMove(game);
    if (!r.ok) return r;
    r.color = color;
    r.pos = -1;
    r.pass = true;
    afterMove(r, '虚着');
    return r;
  }

  function undoMove() {
    if (!currentNode.parent) return false;
    rebuildTo(currentNode.parent);
    if (root.ZenGoUI && root.ZenGoUI.onGameReset) root.ZenGoUI.onGameReset();
    return true;
  }

  function redoMove() {
    if (!currentNode.children.length) return false;
    const nxt = currentNode.children[0];
    const r = applyNodeMove(nxt);
    if (!r.ok) return false;
    currentNode = nxt;
    recordTrend();
    if (root.ZenGoUI && root.ZenGoUI.onGameReset) root.ZenGoUI.onGameReset();
    return true;
  }

  function gotoStart() {
    rebuildTo(treeRoot);
    if (root.ZenGoUI && root.ZenGoUI.onGameReset) root.ZenGoUI.onGameReset();
  }

  function gotoEnd() {
    let n = currentNode;
    while (n.children.length) n = n.children[0];
    rebuildTo(n);
    if (root.ZenGoUI && root.ZenGoUI.onGameReset) root.ZenGoUI.onGameReset();
  }

  function gotoNode(id) {
    function find(n) {
      if (n.id === id) return n;
      for (let i = 0; i < n.children.length; i++) {
        const f = find(n.children[i]);
        if (f) return f;
      }
      return null;
    }
    const node = find(treeRoot);
    if (!node) return false;
    rebuildTo(node);
    if (root.ZenGoUI && root.ZenGoUI.onGameReset) root.ZenGoUI.onGameReset();
    return true;
  }

  function replayMoves(size, komi, coords) {
    game = Game.createGame(size, komi);
    resetTree(size, komi);
    trend = [];
    recordTrend();
    const failed = [];
    for (let i = 0; i < coords.length; i++) {
      const pos = Z.coordToPosSized(coords[i], size);
      const color = game.toPlay;
      const r = Game.playPos(game, pos);
      if (!r.ok) {
        failed.push({ i: i, coord: coords[i], reason: r.reason });
        continue;
      }
      r.color = color;
      r.pos = pos;
      afterMove(r);
    }
    return failed;
  }

  function setPreset(key) {
    if (SGF.PRESETS && SGF.PRESETS[key]) {
      loadSgfText(SGF.PRESETS[key]);
      lastSearch = null;
      return { ok: true, snapshot: snapshot() };
    }
    const preset = root.ZenGoPresets && root.ZenGoPresets[key];
    if (!preset) return false;
    const failed = replayMoves(preset.size, preset.komi, preset.moves);
    treeRoot.props.C = [preset.comment || preset.title];
    treeRoot.comment = preset.comment || preset.title;
    lastSearch = null;
    if (root.ZenGoUI && root.ZenGoUI.onGameReset) root.ZenGoUI.onGameReset();
    return { ok: failed.length === 0, failed: failed, snapshot: snapshot() };
  }

  function loadSgfText(text) {
    const parsed = SGF.parse(text);
    const size = parsed.props.SZ ? parseInt(parsed.props.SZ[0], 10) || 19 : 19;
    const komi = parsed.props.KM ? parseFloat(parsed.props.KM[0]) : 7.5;
    treeRoot = parsed;
    game = Game.createGame(size, komi);
    currentNode = treeRoot;
    trend = [];
    recordTrend();
    let n = treeRoot;
    while (n.children.length) {
      n = n.children[0];
      const r = applyNodeMove(n);
      if (!r.ok) break;
      currentNode = n;
      recordTrend();
    }
    lastSearch = null;
    if (root.ZenGoUI && root.ZenGoUI.onGameReset) root.ZenGoUI.onGameReset();
    return snapshot();
  }

  function exportSgf() {
    treeRoot.props.SZ = [String(game.size)];
    treeRoot.props.KM = [String(game.komi)];
    treeRoot.props.GM = ['1'];
    return SGF.serialize(treeRoot);
  }

  function getSearchState() {
    return {
      size: game.size,
      board: game.board,
      hi: game.hi,
      lo: game.lo,
      toPlay: game.toPlay,
      ko: game.koPoint,
      ancestors: game.ancestors,
      passes: game.passes,
      lastMove: game.lastMove,
      komi: game.komi,
    };
  }

  function runMctsSync(opts) {
    const res = root.ZenGoAI.searchSync(opts || {});
    lastSearch = res;
    return Promise.resolve(res);
  }

  Z.GoAI = root.ZenGoAI;
  Z.SGFCodec = SGF;
  Z.computeInfluence = function (board, size, komi) {
    return root.ZenGoHeatmap.computeInfluence(board, size, komi);
  };
  Z.getGame = function () { return game; };
  Z.getSnapshot = snapshot;
  Z.waitForReady = function () { return Promise.resolve(); };
  Z.setMode = function (m) {
    mode = m || 'pvp';
    if (root.ZenGoUI && root.ZenGoUI.syncModeButtons) root.ZenGoUI.syncModeButtons();
    if (root.ZenGoUI && root.ZenGoUI.maybeAiTurn) root.ZenGoUI.maybeAiTurn();
  };
  Z.getMode = function () { return mode; };
  Z.startBlank = startBlank;
  Z.playCoord = playCoord;
  Z.playPos = function (pos) { return !!playPosInternal(pos).ok; };
  Z.tryPlayPos = playPosInternal;
  Z.passMove = passMove;
  Z.undoMove = undoMove;
  Z.redoMove = redoMove;
  Z.gotoStart = gotoStart;
  Z.gotoEnd = gotoEnd;
  Z.gotoNode = gotoNode;
  Z.getSearchState = getSearchState;
  Z.runMctsSync = runMctsSync;
  Z.countStones = function () {
    let n = 0;
    for (let i = 0; i < game.board.length; i++) if (game.board[i]) n++;
    return n;
  };
  Z.setTier = function (t) { tierLevel = t; };
  Z.getTier = function () { return tierLevel; };
  Z.setKomi = function (k) { game.komi = k; };
  Z.setPreset = setPreset;
  Z.exportSgf = exportSgf;
  Z.loadSgfText = loadSgfText;
  Z.getTreeRoot = function () { return treeRoot; };
  Z.getCurrentNode = function () { return currentNode; };
  Z.getTreeNodeCount = function () { return SGF.countNodes(treeRoot); };
  Z.getTrend = function () { return trend; };
  Z.setLastSearch = function (r) { lastSearch = r; };
  Z.isSoundOn = function () { return soundOn; };
  Z.setSoundOn = function (v) { soundOn = !!v; };
  Z.isAiPaused = function () { return aiPaused; };
  Z.setAiPaused = function (v) { aiPaused = !!v; };
  Z.getAiSpeed = function () { return aiSpeed; };
  Z.setAiSpeed = function (v) { aiSpeed = v; };
  Z.isThinking = function () { return thinking; };
  Z.setThinking = function (v) { thinking = !!v; };
  Z.toggleDeadAt = function (pos) { Game.toggleDeadGroup(game, pos); };
  Z.scoreNow = function () { return Game.scoreNow(game); };
  Z.resumePlay = function () { Game.resumeFromScoring(game); };
  Z.humanColor = function () {
    if (mode === 'pvb') return 1;
    if (mode === 'pvw') return 2;
    if (mode === 'pvp') return game.toPlay;
    return 0;
  };
  Z.ready = false;

  function bootDefault() {
    const result = setPreset('midgame13');
    Z.ready = true;
    Z.defaultPresetResult = result;
    if (root.ZenGoUI && root.ZenGoUI.boot) root.ZenGoUI.boot();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootDefault);
  } else {
    bootDefault();
  }
})(window);
