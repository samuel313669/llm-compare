import {
  BISHOP,
  BLACK,
  EMPTY,
  FILE,
  KING,
  KNIGHT,
  MATERIAL,
  OPPONENT,
  PAWN,
  PIECE_CHARS,
  QUEEN,
  ROOK,
  WHITE,
  algToSq,
  rankOf,
  sq,
  sqToAlg,
  typeOf,
} from '../chess/constants.js';
import { createInitialState, cloneState } from '../chess/state.js';
import { generatesLegalMoves, makeMove } from '../chess/moves.js';
import { getGameStatus } from '../chess/game.js';
import { pickBestMove } from '../ai/search.js';
import { isInCheck } from '../chess/attacks.js';

const PIECE_SVG = {
  wK: '<g fill="#fff" stroke="#222" stroke-width="1.2"><path d="M16 4h4v4h-4zm-2 6h8v2h-2v6h2v2h-8v-2h2v-6h-2z"/><circle cx="18" cy="22" r="6" fill="#fff" stroke="#222" stroke-width="1.2"/></g>',
  wQ: '<g fill="#fff" stroke="#222" stroke-width="1.2"><circle cx="18" cy="6" r="2"/><circle cx="10" cy="10" r="2"/><circle cx="26" cy="10" r="2"/><circle cx="14" cy="8" r="1.5"/><circle cx="22" cy="8" r="1.5"/><path d="M8 12 L18 20 L28 12 L26 24 H10 Z"/><circle cx="18" cy="22" r="6"/></g>',
  wR: '<g fill="#fff" stroke="#222" stroke-width="1.2"><rect x="10" y="6" width="4" height="4"/><rect x="22" y="6" width="4" height="4"/><rect x="8" y="10" width="20" height="6" rx="1"/><rect x="10" y="16" width="16" height="6"/><circle cx="18" cy="22" r="6"/></g>',
  wB: '<g fill="#fff" stroke="#222" stroke-width="1.2"><ellipse cx="18" cy="8" rx="3" ry="5"/><path d="M18 13 Q10 22 18 24 Q26 22 18 13"/><circle cx="18" cy="22" r="6"/></g>',
  wN: '<g fill="#fff" stroke="#222" stroke-width="1.2"><path d="M10 24 Q10 10 20 8 Q26 7 24 14 Q22 18 18 18 L16 24 Z"/><circle cx="22" cy="11" r="1.2" fill="#222"/></g>',
  wP: '<g fill="#fff" stroke="#222" stroke-width="1.2"><circle cx="18" cy="10" r="4"/><path d="M14 14 h8 l-2 10 h-4 z"/><circle cx="18" cy="22" r="6"/></g>',
  bK: '<g fill="#1a1a1a" stroke="#888" stroke-width="1.2"><path d="M16 4h4v4h-4zm-2 6h8v2h-2v6h2v2h-8v-2h2v-6h-2z"/><circle cx="18" cy="22" r="6"/></g>',
  bQ: '<g fill="#1a1a1a" stroke="#888" stroke-width="1.2"><circle cx="18" cy="6" r="2" fill="#333"/><circle cx="10" cy="10" r="2"/><circle cx="26" cy="10" r="2"/><path d="M8 12 L18 20 L28 12 L26 24 H10 Z"/><circle cx="18" cy="22" r="6"/></g>',
  bR: '<g fill="#1a1a1a" stroke="#888" stroke-width="1.2"><rect x="10" y="6" width="4" height="4"/><rect x="22" y="6" width="4" height="4"/><rect x="8" y="10" width="20" height="6" rx="1"/><rect x="10" y="16" width="16" height="6"/><circle cx="18" cy="22" r="6"/></g>',
  bB: '<g fill="#1a1a1a" stroke="#888" stroke-width="1.2"><ellipse cx="18" cy="8" rx="3" ry="5"/><path d="M18 13 Q10 22 18 24 Q26 22 18 13"/><circle cx="18" cy="22" r="6"/></g>',
  bN: '<g fill="#1a1a1a" stroke="#888" stroke-width="1.2"><path d="M10 24 Q10 10 20 8 Q26 7 24 14 Q22 18 18 18 L16 24 Z"/><circle cx="22" cy="11" r="1.2" fill="#ccc"/></g>',
  bP: '<g fill="#1a1a1a" stroke="#888" stroke-width="1.2"><circle cx="18" cy="10" r="4"/><path d="M14 14 h8 l-2 10 h-4 z"/><circle cx="18" cy="22" r="6"/></g>',
};

function pieceKey(piece) {
  if (piece === EMPTY) return null;
  const c = piece > 0 ? 'w' : 'b';
  const t = PIECE_CHARS[typeOf(piece)];
  return c + t;
}

function setupPieceDefs() {
  const defs = document.getElementById('pieceDefs');
  for (const [id, markup] of Object.entries(PIECE_SVG)) {
    const sym = document.createElementNS('http://www.w3.org/2000/svg', 'symbol');
    sym.id = 'piece-' + id;
    sym.setAttribute('viewBox', '0 0 36 36');
    sym.innerHTML = markup;
    defs.appendChild(sym);
  }
}

class AudioEngine {
  constructor() {
    this.ctx = null;
  }
  ensure() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  tone(freq, dur, type = 'sine', gain = 0.08) {
    this.ensure();
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = gain;
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    o.stop(this.ctx.currentTime + dur);
  }
  move() {
    this.tone(180, 0.08, 'triangle', 0.12);
    setTimeout(() => this.tone(120, 0.06, 'sine', 0.06), 30);
  }
  capture() {
    this.tone(140, 0.05, 'square', 0.1);
    this.tone(90, 0.12, 'triangle', 0.14);
  }
  check() {
    this.tone(440, 0.15, 'sine', 0.1);
    this.tone(330, 0.2, 'sine', 0.08);
  }
}

const game = {
  state: createInitialState(),
  flipped: false,
  selected: -1,
  legalTargets: [],
  history: [],
  undoStack: [],
  capturedW: [],
  capturedB: [],
  pendingPromo: null,
  aiThinking: false,
  mode: 'ai',
  humanColor: WHITE,
  difficulty: 'intermediate',
};

const els = {};
const audio = new AudioEngine();

function buildBoardDOM() {
  const files = game.flipped ? [...FILE].reverse() : FILE;
  const ranks = game.flipped
    ? [1, 2, 3, 4, 5, 6, 7, 8]
    : [8, 7, 6, 5, 4, 3, 2, 1];
  for (const id of ['filesTop', 'filesBottom']) {
    const row = document.getElementById(id);
    row.innerHTML = files.map((f) => `<span>${f}</span>`).join('');
  }
  for (const id of ['ranksLeft', 'ranksRight']) {
    const col = document.getElementById(id);
    col.innerHTML = ranks.map((r) => `<span>${r}</span>`).join('');
  }
  const grid = document.getElementById('squaresGrid');
  grid.innerHTML = '';
  for (let vr = 0; vr < 8; vr++) {
    for (let vf = 0; vf < 8; vf++) {
      const cell = document.createElement('div');
      const f = game.flipped ? 7 - vf : vf;
      const r = game.flipped ? vr : 7 - vr;
      const isLight = (vf + vr) % 2 === 1;
      cell.className = 'sq ' + (isLight ? 'light' : 'dark');
      const vi = sq(f, r);
      cell.dataset.vi = String(vi);
      cell.addEventListener('click', () => onSquareClick(vi));
      grid.appendChild(cell);
    }
  }
}

function render() {
  const grid = document.getElementById('squaresGrid');
  if (!grid) return;
  const { board, turn } = game.state;
  const st = getGameStatus(game.state);
  const checkColor = st.inCheck ? turn : null;

  for (const cell of grid.children) {
    const vi = parseInt(cell.dataset.vi, 10);
    const mi = vi;
    const isLight = ((vi & 7) + (vi >> 3)) % 2 === 1;
    cell.className = 'sq ' + (isLight ? 'light' : 'dark');
    cell.classList.toggle('selected', game.selected === mi);
    cell.classList.toggle('last-from', game.lastFrom === mi);
    cell.classList.toggle('last-to', game.lastTo === mi);
    cell.classList.toggle('check-king', checkColor && board[mi] !== EMPTY && typeOf(board[mi]) === KING && (board[mi] > 0 ? WHITE : BLACK) === checkColor);
    const hint = game.legalTargets.find((h) => h.to === mi);
    cell.classList.toggle('hint-dot', hint && !hint.cap);
    cell.classList.toggle('hint-cap', hint && hint.cap);

    let svg = cell.querySelector('svg.piece');
    const p = board[mi];
    if (p === EMPTY) {
      if (svg) svg.remove();
    } else {
      const key = pieceKey(p);
      if (!svg) {
        svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.classList.add('piece');
        svg.setAttribute('viewBox', '0 0 36 36');
        const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        svg.appendChild(use);
        svg.addEventListener('pointerdown', (e) => onPiecePointerDown(e, mi));
        cell.appendChild(svg);
      }
      svg.querySelector('use').setAttribute('href', '#piece-' + key);
    }
  }
  updatePanel(st);
}

function updatePanel(st) {
  const humanTurn =
    game.mode === 'human' || game.state.turn === game.humanColor;
  let msg = game.state.turn === WHITE ? '白方走棋' : '黑方走棋';
  if (st.status === 'checkmate') {
    msg = (st.winner === WHITE ? '白方' : '黑方') + '将杀胜！';
  } else if (st.status === 'stalemate') msg = '逼和 — 和棋';
  else if (st.status === 'draw_insufficient') msg = '子力不足 — 和棋';
  else if (st.inCheck) msg += '（将军！）';
  if (game.aiThinking) msg = 'AI 思考中…';
  els.statusText.textContent = msg;

  let whiteMat = 0;
  let blackMat = 0;
  for (const p of game.capturedW) whiteMat += MATERIAL[typeOf(p)];
  for (const p of game.capturedB) blackMat += MATERIAL[typeOf(p)];
  const diff = blackMat - whiteMat;
  els.matAdv.textContent =
    diff === 0 ? '±0' : diff > 0 ? '+' + diff : String(diff);
  els.capWhite.textContent = game.capturedW.map((p) => PIECE_CHARS[typeOf(p)]).join(' ');
  els.capBlack.textContent = game.capturedB.map((p) => PIECE_CHARS[typeOf(p)]).join(' ');
  els.history.textContent = formatSANHistory();
  els.undoBtn.disabled = game.undoStack.length === 0 || game.aiThinking;
}

function formatSANHistory() {
  let out = '';
  for (let i = 0; i < game.history.length; i += 2) {
    const num = Math.floor(i / 2) + 1;
    out += num + '. ' + game.history[i];
    if (game.history[i + 1]) out += ' ' + game.history[i + 1];
    out += '  ';
  }
  return out.trim();
}

function onSquareClick(vi) {
  if (game.aiThinking) return;
  const sqIndex = vi;
  if (game.mode === 'ai' && game.state.turn !== game.humanColor) return;
  const st = getGameStatus(game.state);
  if (st.status !== 'playing' && st.status !== 'draw_insufficient') {
    if (st.status === 'draw_insufficient') return;
    return;
  }

  const target = game.legalTargets.find((h) => h.to === sqIndex);
  if (game.selected >= 0 && target) {
    tryMove(game.selected, target.to, target.move);
    return;
  }
  selectSquare(sqIndex);
}

function selectSquare(s) {
  const p = game.state.board[s];
  if (p === EMPTY || (p > 0 ? WHITE : BLACK) !== game.state.turn) {
    game.selected = -1;
    game.legalTargets = [];
    render();
    return;
  }
  game.selected = s;
  const moves = generatesLegalMoves(game.state, s);
  game.legalTargets = moves.map((m) => ({
    to: m.to,
    cap: game.state.board[m.to] !== EMPTY || m.flag === 'capture' || m.flag === 'ep',
    move: m,
  }));
  render();
}

function onPiecePointerDown(e, sqIndex) {
  e.preventDefault();
  selectSquare(sqIndex);
}

function tryMove(from, to, move) {
  const m = move || game.legalTargets.find((h) => h.to === to)?.move;
  if (!m || m.from !== from) return;
  if (typeOf(game.state.board[from]) === PAWN) {
    const promoRank = game.state.turn === WHITE ? 0 : 7;
    if (rankOf(to) === promoRank) {
      game.pendingPromo = { move: m };
      els.promoOverlay.classList.add('open');
      return;
    }
  }
  applyMove(m);
}

function applyMove(m) {
  const snap = {
    state: cloneState(game.state),
    capturedW: [...game.capturedW],
    capturedB: [...game.capturedB],
    history: [...game.history],
    lastFrom: game.lastFrom,
    lastTo: game.lastTo,
  };
  game.undoStack.push(snap);

  const captured = game.state.board[m.to];
  const ep = m.flag === 'ep';
  if (captured !== EMPTY || ep) {
    const cap = ep
      ? game.state.board[sq((m.to & 7), rankOf(m.from))]
      : captured;
    if (cap > 0) game.capturedW.push(cap);
    else game.capturedB.push(cap);
    audio.capture();
  } else audio.move();

  const next = makeMove(game.state, m);
  game.state = next;
  game.lastFrom = m.from;
  game.lastTo = m.to;
  game.selected = -1;
  game.legalTargets = [];
  game.history.push(moveToSAN(m, snap.state));

  const st = getGameStatus(game.state);
  if (st.inCheck && st.status === 'playing') audio.check();

  render();
  maybeRunAI();
}

function moveToSAN(m, before) {
  const piece = before.board[m.from];
  const pt = typeOf(piece);
  const cap = before.board[m.to] !== EMPTY || m.flag === 'ep' || m.flag === 'capture';
  if (m.flag === 'castle') return m.to === sq(6, rankOf(m.from)) ? 'O-O' : 'O-O-O';
  if (pt === PAWN) {
    const dest = sqToAlg(m.to);
    if (cap) return FILE[m.from & 7] + 'x' + dest + (m.promotion ? '=' + PIECE_CHARS[m.promotion] : '');
    return dest + (m.promotion ? '=' + PIECE_CHARS[m.promotion] : '');
  }
  let s = PIECE_CHARS[pt];
  s += cap ? 'x' : '';
  s += sqToAlg(m.to);
  if (m.promotion) s += '=' + PIECE_CHARS[m.promotion];
  return s;
}

function maybeRunAI() {
  if (game.mode !== 'ai') return;
  const st = getGameStatus(game.state);
  if (st.status === 'checkmate' || st.status === 'stalemate') return;
  if (game.state.turn === game.humanColor) return;

  game.aiThinking = true;
  render();
  const stateCopy = cloneState(game.state);
  const diff = game.difficulty;
  setTimeout(() => {
    const aiMove = pickBestMove(stateCopy, OPPONENT[game.humanColor], diff);
    game.aiThinking = false;
    if (aiMove) {
      const promo = aiMove.promotion ? { ...aiMove, promotion: QUEEN } : aiMove;
      applyMove(promo);
    }
    render();
  }, 16);
}

function undo() {
  if (!game.undoStack.length) return;
  const snap = game.undoStack.pop();
  game.state = snap.state;
  game.capturedW = snap.capturedW;
  game.capturedB = snap.capturedB;
  game.history = snap.history;
  game.lastFrom = snap.lastFrom;
  game.lastTo = snap.lastTo;
  game.selected = -1;
  game.legalTargets = [];
  if (game.mode === 'ai' && game.undoStack.length) {
    const again = game.undoStack.pop();
    game.state = again.state;
    game.capturedW = again.capturedW;
    game.capturedB = again.capturedB;
    game.history = again.history;
    game.lastFrom = again.lastFrom;
    game.lastTo = again.lastTo;
  }
  render();
}

function newGame() {
  game.state = createInitialState();
  game.history = [];
  game.undoStack = [];
  game.capturedW = [];
  game.capturedB = [];
  game.selected = -1;
  game.legalTargets = [];
  game.lastFrom = game.lastTo = -1;
  game.aiThinking = false;
  render();
  if (game.mode === 'ai' && game.humanColor === BLACK) maybeRunAI();
}

function init() {
  els.statusText = document.getElementById('statusText');
  els.matAdv = document.getElementById('matAdv');
  els.capWhite = document.getElementById('capWhite');
  els.capBlack = document.getElementById('capBlack');
  els.history = document.getElementById('history');
  els.undoBtn = document.getElementById('undoBtn');
  els.promoOverlay = document.getElementById('promoOverlay');

  setupPieceDefs();
  buildBoardDOM();

  document.getElementById('modeSelect').addEventListener('change', (e) => {
    game.mode = e.target.value;
    newGame();
  });
  document.getElementById('colorSelect').addEventListener('change', (e) => {
    game.humanColor = e.target.value === 'w' ? WHITE : BLACK;
    newGame();
  });
  document.getElementById('diffSelect').addEventListener('change', (e) => {
    game.difficulty = e.target.value;
  });
  document.getElementById('flipBtn').addEventListener('click', () => {
    game.flipped = !game.flipped;
    buildBoardDOM();
    render();
  });
  document.getElementById('newBtn').addEventListener('click', newGame);
  els.undoBtn.addEventListener('click', undo);

  els.promoOverlay.querySelectorAll('button[data-p]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = parseInt(btn.dataset.p, 10);
      const pending = game.pendingPromo;
      els.promoOverlay.classList.remove('open');
      game.pendingPromo = null;
      if (pending) {
        applyMove({ ...pending.move, promotion: p });
      }
    });
  });

  document.body.addEventListener(
    'click',
    () => audio.ensure(),
    { once: true },
  );

  game.lastFrom = game.lastTo = -1;
  render();
}

init();