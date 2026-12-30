/** Strength, Vulnerable (+50% dmg taken), Weak (-25% dmg dealt), Poison (tick dmg, -1 stack) */

export const STATUS_META = {
  strength: {
    name: '力量',
    desc: '增加攻击伤害。',
  },
  vulnerable: {
    name: '易伤',
    desc: '受到的攻击伤害 +50%。',
  },
  weak: {
    name: '虚弱',
    desc: '造成的攻击伤害 -25%。',
  },
  poison: {
    name: '中毒',
    desc: '回合开始失去生命，层数 -1。',
  },
};

export function getStrengthBonus(statuses) {
  return statuses.strength ?? 0;
}

export function modifyOutgoingDamage(base, statuses) {
  let dmg = base + getStrengthBonus(statuses);
  if (statuses.weak > 0) {
    dmg = Math.floor(dmg * 0.75);
  }
  return dmg;
}

export function modifyIncomingDamage(base, statuses) {
  let dmg = base;
  if (statuses.vulnerable > 0) {
    dmg = Math.floor(dmg * 1.5);
  }
  return dmg;
}

export function applyStatusesTurnStart(combatant, side) {
  const s = combatant.statuses;
  if (s.poison > 0) {
    const tick = s.poison;
    combatant.hp -= tick;
    s.poison -= 1;
    if (s.poison <= 0) delete s.poison;
  }
  // strength does not decay; vulnerable/weak decay handled after enemy actions for player debuffs - classic STS: vuln/weak tick at turn end of affected
}

export function tickStatusDurations(combatant) {
  for (const id of ['vulnerable', 'weak']) {
    if (combatant.statuses[id] > 0) {
      combatant.statuses[id] -= 1;
      if (combatant.statuses[id] <= 0) delete combatant.statuses[id];
    }
  }
}