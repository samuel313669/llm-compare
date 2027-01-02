import { createRng } from './rng.js';
import { starterDeck, getCardDef } from './cards-data.js';
import {
  createPileState,
  drawCards,
  discardHand,
  playCardFromHand,
  exhaustFromHand,
} from './piles.js';
import { applyStatusesTurnStart } from './status.js';
import { pickEnemyIntent, executeEnemyIntent } from './enemy.js';
import { spawnEnemy } from './enemies-data.js';
import { dealDamageToTarget, applyDamage, addStatus } from './damage.js';
import {
  applyCombatStartRelics,
  onCardPlayedRelic,
  afterPlayerTakesHpLoss,
} from './relics.js';

const MAX_ENERGY = 3;
const HAND_DRAW = 5;

export function createCombatState(options = {}) {
  const seed = options.seed ?? Date.now();
  const rng = createRng(seed);
  const masterDeck = options.deck ?? starterDeck();
  const piles = createPileState(masterDeck, rng);

  const state = {
    seed,
    rng,
    phase: 'player', // player | enemy | won | lost
    turn: 1,
    player: {
      hp: options.playerHp ?? 80,
      maxHp: options.playerMaxHp ?? 80,
      block: 0,
      energy: 0,
      strength: 0,
      statuses: {},
    },
    enemy: options.enemy ?? spawnEnemy('slime'),
    piles,
    stats: { cardsPlayed: 0 },
    relics: options.relics ?? [],
  };

  beginPlayerTurn(state);
  applyCombatStartRelics(state);
  state._hooks = { dealDamageToEnemy: (s, d) => dealDamageToEnemy(s, d) };
  return state;
}

export function beginPlayerTurn(state) {
  state.phase = 'player';
  state.player.block = 0;
  state.player.energy = MAX_ENERGY;
  applyStatusesTurnStart(state.player, 'player');
  drawCards(state.piles, HAND_DRAW, state.rng);
  state.enemy.intent = pickEnemyIntent(state.enemy, state.rng);
}

export function endPlayerTurn(state) {
  if (state.phase !== 'player') return { ok: false, reason: 'not_player_turn' };
  if (state.player.tempStrength) {
    const t = state.player.tempStrength;
    state.player.statuses.strength = Math.max(
      0,
      (state.player.statuses.strength ?? 0) - t,
    );
    if (state.player.statuses.strength === 0) delete state.player.statuses.strength;
    state.player.tempStrength = 0;
  }
  discardHand(state.piles);
  state.phase = 'enemy';
  runEnemyTurn(state);
  if (state.phase === 'won' || state.phase === 'lost') {
    return { ok: true, phase: state.phase };
  }
  state.turn += 1;
  beginPlayerTurn(state);
  return { ok: true, phase: state.phase };
}

function runEnemyTurn(state) {
  const enemy = state.enemy;
  enemy.block = 0;
  applyStatusesTurnStart(enemy, 'enemy');
  executeEnemyIntent(state);
  if (state.player.hp <= 0) {
    state.player.hp = 0;
    state.phase = 'lost';
    return;
  }
  if (enemy.hp <= 0) {
    enemy.hp = 0;
    state.phase = 'won';
  }
}

export function canPlayCard(state, cardUid) {
  if (state.phase !== 'player') return { ok: false, reason: 'not_player_turn' };
  const card = state.piles.hand.find((c) => c.uid === cardUid);
  if (!card) return { ok: false, reason: 'not_in_hand' };
  const def = getCardDef(card);
  if (def.cost > state.player.energy) return { ok: false, reason: 'not_enough_energy' };
  return { ok: true, card, def };
}

export function playCard(state, cardUid, target = 'enemy') {
  const check = canPlayCard(state, cardUid);
  if (!check.ok) return check;

  const { card, def } = check;
  state.player.energy -= def.cost;

  const exhausted = def.exhaust === true;
  const played = playCardFromHand(state.piles, cardUid, !exhausted);
  if (exhausted && played) {
    state.piles.discard.pop();
    state.piles.exhaust.push(played);
  }

  state._damageMultiplier = onCardPlayedRelic(state, def);
  resolveCardEffect(state, def, target);
  state._damageMultiplier = 1;
  state.stats.cardsPlayed += 1;

  if (state.enemy.hp <= 0) {
    state.enemy.hp = 0;
    state.phase = 'won';
  }
  return { ok: true, def };
}

function resolveCardEffect(state, def, target) {
  const p = def.effectParams ?? {};
  const player = state.player;
  const enemy = state.enemy;

  switch (def.effectKey) {
    case 'damage':
      dealDamageToEnemy(state, p.amount);
      break;
    case 'damageMulti':
      for (let i = 0; i < (p.hits ?? 1); i++) {
        dealDamageToEnemy(state, p.amount);
      }
      break;
    case 'gainStrength':
      addStatus(player, 'strength', p.amount);
      break;
    case 'poison':
      addStatus(enemy, 'poison', p.amount);
      break;
    case 'applyWeak':
      addStatus(enemy, 'weak', p.amount);
      break;
    case 'block':
      player.block += p.amount;
      break;
    case 'damageVulnerable':
      dealDamageToEnemy(state, p.damage);
      addStatus(enemy, 'vulnerable', p.vulnerable);
      break;
    case 'draw':
      drawCards(state.piles, p.count, state.rng);
      break;
    case 'damageBlock':
      dealDamageToEnemy(state, p.damage);
      player.block += p.block;
      break;
    case 'blockDraw':
      player.block += p.block;
      drawCards(state.piles, p.draw, state.rng);
      break;
    case 'damageWeak':
      dealDamageToEnemy(state, p.damage);
      addStatus(enemy, 'weak', p.weak);
      break;
    case 'damagePoison':
      dealDamageToEnemy(state, p.damage);
      addStatus(enemy, 'poison', p.poison);
      break;
    case 'tempStrength':
      addStatus(player, 'strength', p.amount);
      player.tempStrength = (player.tempStrength ?? 0) + p.amount;
      break;
    case 'doublePoison':
      if (enemy.statuses.poison > 0) {
        enemy.statuses.poison *= 2;
      }
      break;
    case 'bodySlam':
      dealDamageToEnemy(state, player.block);
      break;
    case 'hpForEnergy':
      player.hp -= p.hp;
      afterPlayerTakesHpLoss(state, p.hp);
      player.energy += p.energy;
      break;
    case 'offering':
      player.hp -= p.hp;
      afterPlayerTakesHpLoss(state, p.hp);
      drawCards(state.piles, p.draw, state.rng);
      player.energy += p.energy;
      break;
    case 'powerRupture':
      break;
    default:
      break;
  }
}

export function dealDamageToEnemy(state, baseDamage) {
  const mult = state._damageMultiplier ?? 1;
  return dealDamageToTarget(
    state.player.statuses,
    state.enemy,
    baseDamage * mult,
  );
}

export function dealDamageToPlayer(state, baseDamage) {
  const extra = state.enemy.strength ?? 0;
  return dealDamageToTarget(state.enemy.statuses, state.player, baseDamage, extra);
}

export { applyDamage, addStatus };

export { MAX_ENERGY, HAND_DRAW };