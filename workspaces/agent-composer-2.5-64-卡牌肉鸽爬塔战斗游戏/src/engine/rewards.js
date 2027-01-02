import { createCardInstance, CARD_LIBRARY } from './cards-data.js';
import { REWARD_CARD_IDS } from './cards-pool.js';
import { RELIC_IDS, RELIC_LIBRARY } from './relics.js';

export { RELIC_LIBRARY };

export function rollCardRewards(rng, count = 3) {
  const pool = REWARD_CARD_IDS.slice();
  const picks = [];
  while (picks.length < count && pool.length) {
    const id = rng.pick(pool);
    picks.push(id);
    pool.splice(pool.indexOf(id), 1);
  }
  return picks.map((id) => createCardInstance(id));
}

export function addCardToDeck(run, cardInstance) {
  run.masterDeck.push(cardInstance);
}

export function skipCardReward(run) {
  run.pendingReward = null;
}

export function pickCardReward(run, cardInstance) {
  addCardToDeck(run, cardInstance);
  run.pendingReward = null;
}

export function rollRelicReward(rng) {
  const id = rng.pick(RELIC_IDS);
  return id;
}

export function upgradeCardInDeck(run, cardUid) {
  const card = run.masterDeck.find((c) => c.uid === cardUid);
  if (!card || card.upgraded) return { ok: false, reason: 'invalid' };
  card.upgraded = true;
  return { ok: true, card };
}

export function countUniqueCards() {
  return Object.keys(CARD_LIBRARY).length;
}