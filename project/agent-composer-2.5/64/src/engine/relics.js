import { addStatus } from './damage.js';
import { drawCards } from './piles.js';

export const RELIC_LIBRARY = {
  bag_of_preparation: {
    id: 'bag_of_preparation',
    name: '准备背包',
    description: '每场战斗开始时额外抽 1 张牌。',
  },
  vajra: {
    id: 'vajra',
    name: '金刚杵',
    description: '战斗开始时获得 1 点力量。',
  },
  bag_of_marbles: {
    id: 'bag_of_marbles',
    name: '弹珠袋',
    description: '战斗开始时对敌人施加 1 层易伤。',
  },
  bronze_scales: {
    id: 'bronze_scales',
    name: '铜鳞片',
    description: '受到攻击时对敌人造成 3 点伤害。',
  },
  burning_blood: {
    id: 'burning_blood',
    name: '燃烧之血',
    description: '每场战斗结束后回复 6 点生命。',
  },
  pen_nib: {
    id: 'pen_nib',
    name: '笔尖',
    description: '每打出第 3 张攻击牌，伤害翻倍。',
  },
};

export const RELIC_IDS = Object.keys(RELIC_LIBRARY);

export function hasRelic(runOrCombat, id) {
  const list = runOrCombat.relics ?? [];
  return list.includes(id);
}

export function applyCombatStartRelics(state) {
  if (hasRelic(state, 'bag_of_preparation')) {
    drawCards(state.piles, 1, state.rng);
  }
  if (hasRelic(state, 'vajra')) {
    addStatus(state.player, 'strength', 1);
  }
  if (hasRelic(state, 'bag_of_marbles')) {
    addStatus(state.enemy, 'vulnerable', 1);
  }
  state.combatMeta = { attackCardsPlayed: 0 };
}

export function afterPlayerTakesHpLoss(state, amount) {
  if (amount <= 0) return;
  if (hasRelic(state, 'bronze_scales')) {
    const { dealDamageToEnemy } = state._hooks ?? {};
    if (dealDamageToEnemy) dealDamageToEnemy(state, 3);
  }
}

export function onCardPlayedRelic(state, def) {
  if (def.type !== 'attack') return 1;
  state.combatMeta = state.combatMeta ?? { attackCardsPlayed: 0 };
  state.combatMeta.attackCardsPlayed += 1;
  if (hasRelic(state, 'pen_nib') && state.combatMeta.attackCardsPlayed % 3 === 0) {
    return 2;
  }
  return 1;
}

export function afterCombatHeal(run) {
  if (hasRelic(run, 'burning_blood')) {
    run.playerHp = Math.min(run.playerMaxHp, run.playerHp + 6);
  }
}