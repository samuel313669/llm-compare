/** Enemy templates with intent patterns */

export const ENEMIES = {
  jaw_worm: {
    id: 'jaw_worm',
    name: '啃噬虫',
    maxHp: 42,
    patterns: [
      { type: 'attack', value: 11 },
      { type: 'block', value: 6 },
      { type: 'attack', value: 7 },
    ],
  },
  hex_ghost: {
    id: 'hex_ghost',
    name: '咒灵',
    maxHp: 36,
    patterns: [
      { type: 'debuff', status: 'weak', value: 2 },
      { type: 'attack', value: 9 },
      { type: 'debuff', status: 'vulnerable', value: 2 },
    ],
  },
  slime: {
    id: 'slime',
    name: '黏液怪',
    maxHp: 48,
    patterns: [
      { type: 'attack', value: 12 },
      { type: 'attack', value: 7 },
      { type: 'block', value: 8 },
      { type: 'debuff', status: 'vulnerable', value: 2 },
    ],
  },
  cultist: {
    id: 'cultist',
    name: '邪教徒',
    maxHp: 54,
    patterns: [
      { type: 'buff', value: 3 },
      { type: 'attack', value: 6 },
      { type: 'attack', value: 6 },
      { type: 'debuff', status: 'weak', value: 2 },
    ],
  },
  boss_sentinel: {
    id: 'boss_sentinel',
    name: '回声哨卫',
    maxHp: 120,
    patterns: [
      { type: 'attack', value: 18 },
      { type: 'block', value: 15 },
      { type: 'debuff', status: 'weak', value: 2 },
      { type: 'attack', value: 24 },
      { type: 'buff', value: 4 },
    ],
  },
  poison_mite: {
    id: 'poison_mite',
    name: '毒螨',
    maxHp: 38,
    patterns: [
      { type: 'attack', value: 8 },
      { type: 'debuff', status: 'poison', value: 3 },
      { type: 'block', value: 6 },
      { type: 'attack', value: 5 },
    ],
  },
};

export function spawnEnemy(id) {
  const tpl = ENEMIES[id] ?? ENEMIES.slime;
  return {
    id: tpl.id,
    name: tpl.name,
    hp: tpl.maxHp,
    maxHp: tpl.maxHp,
    block: 0,
    strength: 0,
    statuses: {},
    intent: null,
    patternIndex: 0,
    patterns: tpl.patterns.map((p) => ({ ...p })),
  };
}