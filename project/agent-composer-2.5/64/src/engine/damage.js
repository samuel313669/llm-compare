import { modifyOutgoingDamage, modifyIncomingDamage } from './status.js';

export function applyDamage(combatant, amount) {
  let remaining = amount;
  if (combatant.block > 0) {
    const blocked = Math.min(combatant.block, remaining);
    combatant.block -= blocked;
    remaining -= blocked;
  }
  combatant.hp -= remaining;
  return { damage: amount, hpLoss: remaining, blocked: amount - remaining };
}


export function dealDamageToTarget(attackerStatuses, defender, baseDamage, extraStrength = 0) {
  const combined = { ...attackerStatuses, strength: (attackerStatuses.strength ?? 0) + extraStrength };
  let dmg = Math.max(0, baseDamage);
  dmg = modifyOutgoingDamage(dmg, combined);
  dmg = modifyIncomingDamage(dmg, defender.statuses);
  return applyDamage(defender, dmg);
}

export function addStatus(combatant, id, stacks) {
  if (!stacks) return;
  combatant.statuses[id] = (combatant.statuses[id] ?? 0) + stacks;
}