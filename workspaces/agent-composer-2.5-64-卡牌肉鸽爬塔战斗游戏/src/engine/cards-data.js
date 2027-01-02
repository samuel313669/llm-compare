import { POOL_CARDS } from './cards-pool.js';

export const CARD_TYPES = { ATTACK: 'attack', SKILL: 'skill', POWER: 'power' };
export const RARITY = { BASIC: 'basic', COMMON: 'common', UNCOMMON: 'uncommon', RARE: 'rare' };

/** @typedef {{ id: string, name: string, type: string, rarity: string, cost: number, upgraded?: boolean, exhaust?: boolean, ethereal?: boolean, description: string, effectKey: string, effectParams?: Record<string, number> }} CardDef */

/** @type {Record<string, CardDef>} */
export const CARD_LIBRARY = {
  strike: {
    id: 'strike',
    name: '打击',
    type: CARD_TYPES.ATTACK,
    rarity: RARITY.BASIC,
    cost: 1,
    description: '造成 6 点伤害。',
    effectKey: 'damage',
    effectParams: { amount: 6 },
  },
  defend: {
    id: 'defend',
    name: '防御',
    type: CARD_TYPES.SKILL,
    rarity: RARITY.BASIC,
    cost: 1,
    description: '获得 5 点护盾。',
    effectKey: 'block',
    effectParams: { amount: 5 },
  },
  bash: {
    id: 'bash',
    name: '重击',
    type: CARD_TYPES.ATTACK,
    rarity: RARITY.BASIC,
    cost: 2,
    description: '造成 8 点伤害。施加 2 层易伤。',
    effectKey: 'damageVulnerable',
    effectParams: { damage: 8, vulnerable: 2 },
  },
  tactic_draw: {
    id: 'tactic_draw',
    name: '战术过牌',
    type: CARD_TYPES.SKILL,
    rarity: RARITY.BASIC,
    cost: 0,
    description: '抽 2 张牌。',
    effectKey: 'draw',
    effectParams: { count: 2 },
  },
  ...POOL_CARDS,
};

export function createCardInstance(defId, uid) {
  const def = CARD_LIBRARY[defId];
  if (!def) throw new Error(`Unknown card: ${defId}`);
  return {
    uid: uid ?? `${defId}_${Math.random().toString(36).slice(2, 9)}`,
    defId,
    upgraded: def.upgraded ?? false,
  };
}

export function getCardDef(instance) {
  const base = CARD_LIBRARY[instance.defId];
  if (!instance.upgraded) return base;
  return applyUpgrade(base);
}

function applyUpgrade(def) {
  const u = { ...def, upgraded: true, name: `${def.name}+` };
  switch (def.id) {
    case 'strike':
      return { ...u, effectParams: { amount: 9 }, description: '造成 9 点伤害。' };
    case 'defend':
      return { ...u, effectParams: { amount: 8 }, description: '获得 8 点护盾。' };
    case 'bash':
      return {
        ...u,
        effectParams: { damage: 10, vulnerable: 3 },
        description: '造成 10 点伤害。施加 3 层易伤。',
      };
    case 'tactic_draw':
      return { ...u, effectParams: { count: 3 }, description: '抽 3 张牌。' };
    default:
      return u;
  }
}

export function starterDeck() {
  const ids = [
    'strike',
    'strike',
    'strike',
    'strike',
    'defend',
    'defend',
    'defend',
    'defend',
    'bash',
    'tactic_draw',
  ];
  return ids.map((id, i) => createCardInstance(id, `starter_${i}`));
}