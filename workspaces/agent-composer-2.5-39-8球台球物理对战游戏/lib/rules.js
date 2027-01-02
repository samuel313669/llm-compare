import { ballType, SOLID, STRIPE } from './balls.js';

export const P1 = 1;
export const P2 = 2;

/**
 * @typedef {{
 *   mode: 'local'|'ai',
 *   current: number,
 *   groups: { [key:number]: 'solid'|'stripe'|null },
 *   openTable: boolean,
 *   ballInHand: boolean,
 *   ballInHandPlayer: number|null,
 *   gameOver: boolean,
 *   winner: number|null,
 *   pocketedSolids: number[],
 *   pocketedStripes: number[],
 *   fouls: number,
 * }} RuleState
 */

export function initialRuleState(mode = 'local') {
  return {
    mode,
    current: P1,
    groups: { [P1]: null, [P2]: null },
    openTable: true,
    ballInHand: false,
    ballInHandPlayer: null,
    gameOver: false,
    winner: null,
    pocketedSolids: [],
    pocketedStripes: [],
    fouls: 0,
  };
}

export function opponent(p) {
  return p === P1 ? P2 : P1;
}

export function assignGroupFromFirstPot(state, ballId, potter) {
  if (!state.openTable || state.groups[potter]) return state;
  const t = ballType(ballId);
  if (t !== SOLID && t !== STRIPE) return state;
  const other = t === SOLID ? STRIPE : SOLID;
  const next = { ...state, groups: { ...state.groups } };
  next.groups[potter] = t;
  next.groups[opponent(potter)] = other;
  next.openTable = false;
  return next;
}

export function registerPocket(state, ballId) {
  const next = { ...state, pocketedSolids: [...state.pocketedSolids], pocketedStripes: [...state.pocketedStripes] };
  const t = ballType(ballId);
  if (t === SOLID) next.pocketedSolids.push(ballId);
  if (t === STRIPE) next.pocketedStripes.push(ballId);
  return next;
}

export function hasClearedGroup(state, player) {
  const g = state.groups[player];
  if (!g) return false;
  const pocketed = g === SOLID ? state.pocketedSolids : state.pocketedStripes;
  return pocketed.length >= 7;
}

export function isLegalObjectBall(state, player, ballId) {
  if (ballId === 0 || ballId === 8) return false;
  if (state.openTable) return ballType(ballId) === SOLID || ballType(ballId) === STRIPE;
  const g = state.groups[player];
  return ballType(ballId) === g;
}

export function shotResult(state, events) {
  /** events: { pocketed: number[], cueScratch: boolean, firstHit: number|null, calledEight?: boolean } */
  let next = { ...state };
  let foul = false;
  let continueTurn = false;

  if (events.cueScratch) {
    foul = true;
    next.ballInHand = true;
    next.ballInHandPlayer = opponent(next.current);
  }

  const pottedEight = events.pocketed.includes(8);
  const otherPots = events.pocketed.filter((id) => id !== 8);

  for (const id of otherPots) {
    next = registerPocket(next, id);
    next = assignGroupFromFirstPot(next, id, next.current);
  }

  if (pottedEight) {
    if (!hasClearedGroup(next, next.current)) {
      next.gameOver = true;
      next.winner = opponent(next.current);
    } else if (!foul) {
      next.gameOver = true;
      next.winner = next.current;
    } else {
      next.gameOver = true;
      next.winner = opponent(next.current);
    }
    return { state: next, foul, continueTurn: false };
  }

  if (!state.openTable && events.firstHit != null) {
    const legalFirst =
      events.firstHit === 8
        ? hasClearedGroup(next, next.current)
        : isLegalObjectBall(next, next.current, events.firstHit);
    if (!legalFirst) foul = true;
  }

  if (foul) {
    next.ballInHand = true;
    next.ballInHandPlayer = opponent(next.current);
    next.current = opponent(next.current);
    return { state: next, foul, continueTurn: false };
  }

  if (otherPots.length > 0) {
    continueTurn = true;
  } else {
    next.current = opponent(next.current);
  }

  return { state: next, foul, continueTurn };
}

export function remainingIcons(state, player) {
  const g = state.groups[player];
  if (!g) return { type: null, ids: [] };
  const all = g === SOLID ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
  const pocketed = new Set(g === SOLID ? state.pocketedSolids : state.pocketedStripes);
  return { type: g, ids: all.filter((id) => !pocketed.has(id)) };
}