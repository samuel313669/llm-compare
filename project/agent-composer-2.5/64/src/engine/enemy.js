import { dealDamageToTarget, addStatus } from './damage.js';
import { tickStatusDurations } from './status.js';
import { afterPlayerTakesHpLoss } from './relics.js';

export const INTENT_LABELS = {
  attack: (v) => `攻击 ${v}`,
  block: (v) => `获得护盾 ${v}`,
  debuff: (v, s) => `施加 ${v} 层${s === 'vulnerable' ? '易伤' : s}`,
  buff: (v) => `蓄力 +${v} 力量`,
};

export function pickEnemyIntent(enemy, _rng) {
  const pattern = enemy.patterns[enemy.patternIndex % enemy.patterns.length];
  enemy.patternIndex = (enemy.patternIndex + 1) % enemy.patterns.length;
  return { ...pattern };
}

export function executeEnemyIntent(state) {
  const enemy = state.enemy;
  const intent = enemy.intent;
  if (!intent) return;

  switch (intent.type) {
    case 'attack': {
      const str = enemy.strength ?? 0;
      const hpBefore = state.player.hp;
      dealDamageToTarget(enemy.statuses, state.player, intent.value, str);
      const loss = hpBefore - state.player.hp;
      if (loss > 0) afterPlayerTakesHpLoss(state, loss);
      break;
    }
    case 'block':
      enemy.block += intent.value;
      break;
    case 'debuff': {
      const st = intent.status ?? 'vulnerable';
      addStatus(state.player, st, intent.value);
      break;
    }
    case 'buff':
      enemy.strength = (enemy.strength ?? 0) + intent.value;
      break;
    default:
      break;
  }

  tickStatusDurations(enemy);
  tickStatusDurations(state.player);
}