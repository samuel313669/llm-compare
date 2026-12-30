const PAD = 30;
const CELL = 60;

const audio = { ctx: null };

function ensureAudio() {
  if (!audio.ctx) audio.ctx = new AudioContext();
  return audio.ctx;
}

function playMoveSound() {
  const ctx = ensureAudio();
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(180, t);
  osc.frequency.exponentialRampToValueAtTime(90, t + 0.08);
  g.gain.setValueAtTime(0.25, t);
  g.gain.exponentialRampToValueAtTime(0.01, t + 0.12);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.12);
}

function playCheckSound() {
  const ctx = ensureAudio();
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, t);
  osc.frequency.setValueAtTime(660, t + 0.1);
  g.gain.setValueAtTime(0.2, t);
  g.gain.exponentialRampToValueAtTime(0.01, t + 0.25);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.25);
}

const state = {
  game: new Game(),
  selected: null,
  hints: [],
  flipped: false,
  aiBusy: false,
};

const els = {};

function cellXY(file, rank) {
  const r = state.flipped ? 9 - rank : rank;
  const f = state.flipped ? 8 - file : file;
  return [PAD + f * CELL, PAD + r * CELL];
}

function boardCoords(x, y) {
  const f = Math.round((x - PAD) / CELL);
  const r = Math.round((y - PAD) / CELL);
  if (f < 0 || f > 8 || r < 0 || r > 9) return null;
  const rank = state.flipped ? 9 - r : r;
  const file = state.flipped ? 8 - f : f;
  return { file, rank };
}

function drawBoardStatic(svg) {
  const ns = 'http://www.w3.org/2000/svg';
  const defs = document.createElementNS(ns, 'defs');
  const wood = document.createElementNS(ns, 'linearGradient');
  wood.id = 'wood';
  wood.setAttribute('x1', '0');
  wood.setAttribute('y1', '0');
  wood.setAttribute('x2', '1');
  wood.setAttribute('y2', '1');
  ['#f0d4a0', '#d4a86a', '#c49452'].forEach((c, i) => {
    const s = document.createElementNS(ns, 'stop');
    s.setAttribute('offset', `${i * 50}%`);
    s.setAttribute('stop-color', c);
    wood.appendChild(s);
  });
  defs.appendChild(wood);
  svg.appendChild(defs);

  const bg = document.createElementNS(ns, 'rect');
  bg.setAttribute('width', '540');
  bg.setAttribute('height', '600');
  bg.setAttribute('fill', 'url(#wood)');
  svg.appendChild(bg);

  const g = document.createElementNS(ns, 'g');
  g.setAttribute('stroke', '#4a3520');
  g.setAttribute('stroke-width', '1.5');
  g.setAttribute('fill', 'none');

  const left = PAD;
  const top = PAD;
  const right = PAD + 8 * CELL;
  const bottom = PAD + 9 * CELL;

  for (let i = 0; i < 10; i++) {
    const y = top + i * CELL;
    const x0 = i === 0 || i === 9 ? left : left;
    const x1 = i === 0 || i === 9 ? right : right;
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', x0);
    line.setAttribute('y1', y);
    line.setAttribute('x2', x1);
    line.setAttribute('y2', y);
    g.appendChild(line);
  }
  for (let i = 0; i < 9; i++) {
    const x = left + i * CELL;
    const seg = (y1, y2) => {
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', x);
      line.setAttribute('y1', y1);
      line.setAttribute('x2', x);
      line.setAttribute('y2', y2);
      g.appendChild(line);
    };
    seg(top, top + 4 * CELL);
    seg(top + 5 * CELL, bottom);
  }

  const river = document.createElementNS(ns, 'text');
  river.setAttribute('x', '270');
  river.setAttribute('y', top + 4.55 * CELL);
  river.setAttribute('text-anchor', 'middle');
  river.setAttribute('fill', '#5a3e22');
  river.setAttribute('font-size', '22');
  river.setAttribute('font-family', 'KaiTi, serif');
  river.textContent = '楚 河          汉 界';
  svg.appendChild(river);

  const palace = (rankTop) => {
    const x0 = left + 3 * CELL;
    const y0 = top + rankTop * CELL;
    const x1 = left + 5 * CELL;
    const y1 = top + (rankTop + 2) * CELL;
    const d1 = document.createElementNS(ns, 'line');
    d1.setAttribute('x1', x0);
    d1.setAttribute('y1', y0);
    d1.setAttribute('x2', x1);
    d1.setAttribute('y2', y1);
    const d2 = document.createElementNS(ns, 'line');
    d2.setAttribute('x1', x1);
    d2.setAttribute('y1', y0);
    d2.setAttribute('x2', x0);
    d2.setAttribute('y2', y1);
    g.appendChild(d1);
    g.appendChild(d2);
  };
  palace(0);
  palace(7);

  const star = (f, r) => {
    const [cx, cy] = [left + f * CELL, top + r * CELL];
    const mk = (dx, dy) => {
      const l = document.createElementNS(ns, 'line');
      l.setAttribute('x1', cx);
      l.setAttribute('y1', cy);
      l.setAttribute('x2', cx + dx);
      l.setAttribute('y2', cy + dy);
      l.setAttribute('stroke-width', '1');
      g.appendChild(l);
    };
    mk(-10, 0); mk(10, 0); mk(0, -10); mk(0, 10);
  };
  [[2, 2], [6, 2], [2, 7], [6, 7]].forEach(([f, r]) => star(f, r));

  svg.appendChild(g);
}

function render() {
  const svg = els.board;
  svg.querySelectorAll('.dynamic').forEach((n) => n.remove());
  const ns = 'http://www.w3.org/2000/svg';
  const layer = document.createElementNS(ns, 'g');
  layer.setAttribute('class', 'dynamic');

  const lm = state.game.state.lastMove;
  if (lm) {
    const mark = (file, rank, cls) => {
      const [x, y] = cellXY(file, rank);
      const sq = document.createElementNS(ns, 'rect');
      sq.setAttribute('class', cls);
      sq.setAttribute('x', x - 26);
      sq.setAttribute('y', y - 26);
      sq.setAttribute('width', '52');
      sq.setAttribute('height', '52');
      layer.appendChild(sq);
    };
    mark(lm.fromFile, lm.fromRank, 'last-from');
    mark(lm.toFile, lm.toRank, 'last-to');
  }

  for (const m of state.hints) {
    const [x, y] = cellXY(m.toFile, m.toRank);
    if (m.capture) {
      const c = document.createElementNS(ns, 'circle');
      c.setAttribute('class', 'capture-hint');
      c.setAttribute('cx', x);
      c.setAttribute('cy', y);
      c.setAttribute('r', '26');
      layer.appendChild(c);
    } else {
      const c = document.createElementNS(ns, 'circle');
      c.setAttribute('class', 'dot-hint');
      c.setAttribute('cx', x);
      c.setAttribute('cy', y);
      c.setAttribute('r', '7');
      layer.appendChild(c);
    }
  }

  const board = state.game.board;
  for (let rank = 0; rank < RANKS; rank++) {
    for (let file = 0; file < FILES; file++) {
      const p = board[rank][file];
      if (!p) continue;
      const [x, y] = cellXY(file, rank);
      const g = document.createElementNS(ns, 'g');
      g.setAttribute('class', 'piece');
      g.dataset.file = String(file);
      g.dataset.rank = String(rank);
      const outer = document.createElementNS(ns, 'circle');
      outer.setAttribute('cx', x);
      outer.setAttribute('cy', y);
      outer.setAttribute('r', '26');
      outer.setAttribute('fill', p.color === RED ? '#f4e4c1' : '#d8c4a0');
      outer.setAttribute('stroke', p.color === RED ? '#a52a2a' : '#333');
      outer.setAttribute('stroke-width', '3');
      const inner = document.createElementNS(ns, 'circle');
      inner.setAttribute('cx', x);
      inner.setAttribute('cy', y);
      inner.setAttribute('r', '22');
      inner.setAttribute('fill', 'none');
      inner.setAttribute('stroke', p.color === RED ? '#8b1a1a' : '#222');
      inner.setAttribute('stroke-width', '1');
      const text = document.createElementNS(ns, 'text');
      text.setAttribute('x', x);
      text.setAttribute('y', y + 8);
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('font-size', '24');
      text.setAttribute('font-family', 'KaiTi, serif');
      text.setAttribute('fill', p.color === RED ? '#b22222' : '#111');
      text.textContent = PIECE_CHARS[p.color][p.type];
      if (
        state.selected &&
        state.selected.file === file &&
        state.selected.rank === rank
      ) {
        g.classList.add('selected');
      }
      g.appendChild(outer);
      g.appendChild(inner);
      g.appendChild(text);
      layer.appendChild(g);
    }
  }
  svg.appendChild(layer);
  refreshPanel();
}

function refreshPanel() {
  const g = state.game;
  const turnLabel = g.turn === RED ? '红方' : '黑方';
  let text = g.state.result
    ? g.state.result.outcome === 'checkmate'
      ? `${g.state.result.winner === RED ? '红' : '黑'}方胜（将死）`
      : `${g.state.result.winner === RED ? '红' : '黑'}方胜（困毙）`
    : `${turnLabel}行棋`;
  if (g.state.inCheck && !g.state.result) text += ' · 将军';
  if (g.state.consecutiveChecks[g.turn === RED ? 'black' : 'red'] >= 2) {
    text += ' · 连续将军';
  }
  els.status.textContent = text;

  els.moves.innerHTML = '';
  g.history.forEach((h) => {
    const li = document.createElement('li');
    li.textContent = h.notation;
    els.moves.appendChild(li);
  });

  const banner = els.checkBanner;
  if (g.state.inCheck && !g.state.result) {
    banner.hidden = false;
    banner.style.display = 'flex';
    setTimeout(() => {
      banner.hidden = true;
      banner.style.display = 'none';
    }, 1200);
  }
}

function humanColor() {
  return els.humanColor.value;
}

function isHumanTurn() {
  if (els.mode.value === 'local') return true;
  return state.game.turn === humanColor();
}

function aiColor() {
  return humanColor() === RED ? BLACK : RED;
}

function applyMove(move) {
  const r = state.game.play(move);
  if (!r.ok) return false;
  state.selected = null;
  state.hints = [];
  playMoveSound();
  if (r.check) playCheckSound();
  render();
  scheduleAi();
  return true;
}

function scheduleAi() {
  if (els.mode.value !== 'ai' || state.game.state.result || state.aiBusy) return;
  if (state.game.turn !== aiColor()) return;
  state.aiBusy = true;
  const thinkLabel = aiColor() === RED ? '红方思考中…' : '黑方思考中…';
  els.aiThink.textContent = thinkLabel;
  els.aiThink.hidden = false;
  const level = els.difficulty.value;
  const board = state.game.board;
  pickBestMoveAsync(board, aiColor(), level).then((move) => {
    state.aiBusy = false;
    els.aiThink.hidden = true;
    if (move && state.game.turn === aiColor()) applyMove(move);
  });
}

function onSquareClick(file, rank) {
  if (state.aiBusy || state.game.state.result) return;
  if (!isHumanTurn()) return;

  const piece = state.game.board[rank][file];
  const color = state.game.turn;

  if (
    state.selected &&
    state.hints.some((m) => m.toFile === file && m.toRank === rank)
  ) {
    applyMove({
      fromFile: state.selected.file,
      fromRank: state.selected.rank,
      toFile: file,
      toRank: rank,
    });
    return;
  }

  if (piece && piece.color === color) {
    state.selected = { file, rank };
    const pseudo = pseudoLegalMovesFrom(state.game.board, file, rank);
    state.hints = pseudo.filter((m) => isLegalMove(state.game.board, m, color));
    render();
    return;
  }
  state.selected = null;
  state.hints = [];
  render();
}

function undo() {
  const steps = els.mode.value === 'ai' ? 2 : 1;
  if (state.game.undo(steps)) {
    state.selected = null;
    state.hints = [];
    state.aiBusy = false;
    els.aiThink.hidden = true;
    render();
  }
}

function newGame() {
  state.game = new Game();
  state.selected = null;
  state.hints = [];
  state.aiBusy = false;
  els.aiThink.hidden = true;
  render();
  if (els.mode.value === 'ai' && humanColor() === BLACK) scheduleAi();
}

function init() {
  els.board = document.getElementById('board');
  els.status = document.getElementById('status');
  els.moves = document.getElementById('moves');
  els.mode = document.getElementById('mode');
  els.humanColor = document.getElementById('human-color');
  els.difficulty = document.getElementById('difficulty');
  els.aiThink = document.getElementById('ai-think');
  els.checkBanner = document.getElementById('check-banner');

  drawBoardStatic(els.board);
  render();

  els.board.addEventListener('click', (ev) => {
    ensureAudio();
    const pt = els.board.createSVGPoint();
    pt.x = ev.clientX;
    pt.y = ev.clientY;
    const ctm = els.board.getScreenCTM();
    if (!ctm) return;
    const p = pt.matrixTransform(ctm.inverse());
    const coord = boardCoords(p.x, p.y);
    if (coord) onSquareClick(coord.file, coord.rank);
  });

  document.getElementById('btn-undo').onclick = () => undo();
  document.getElementById('btn-flip').onclick = () => {
    state.flipped = !state.flipped;
    render();
  };
  document.getElementById('btn-new').onclick = () => newGame();
  els.mode.onchange = () => newGame();
  els.humanColor.onchange = () => newGame();
}

document.addEventListener('DOMContentLoaded', init);