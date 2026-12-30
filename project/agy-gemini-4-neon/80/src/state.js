/* ==========================================================================
   Centralized Game State, Party Power, Sigil Trait Stacking & Diff Preview
   ========================================================================== */

import { CHARACTERS_DATA, QUESTS_DATA, SIGIL_MAP, TRAIT_DEFS } from './data.js';

function cloneChar(c) {
  return {
    ...c,
    equippedSkills: [...c.defaultSkills],
    equippedSigils: [...c.defaultSigils],
  };
}

export function createInitialState() {
  const roster = {};
  for (const c of CHARACTERS_DATA) {
    roster[c.id] = cloneChar(c);
  }
  return {
    screen: 'title',
    history: [],
    // Canonical starting 4-member party: 艾琳 (player), 罗克, 希娅, 巴尔多
    partyIds: ['aylin', 'roke', 'thea', 'baldo'],
    roster,
    selectedDifficulty: 'extreme',
    selectedQuestId: 'q-caldera-roar',
    settings: {
      audio: true,
      textSpeed: 'standard',
      dmgScale: 'large',
    },
    lastBattleResult: {
      clearTime: 138.42,
      rank: 'S+',
      contributions: [
        { id: 'aylin', score: 342800, expGain: 11200 },
        { id: 'thea',  score: 298400, expGain: 10400 },
        { id: 'roke',  score: 261500, expGain: 9800 },
        { id: 'baldo', score: 214200, expGain: 9200 },
      ],
    },
  };
}

export function getSelectedQuest(state) {
  return QUESTS_DATA.find((q) => q.id === state.selectedQuestId) || QUESTS_DATA[4];
}

export function computeAggregatedTraits(sigilIds) {
  const map = new Map();
  for (const sid of sigilIds) {
    const s = SIGIL_MAP[sid];
    if (!s) continue;
    const prev = map.get(s.trait) || { traitId: s.trait, totalLv: 0, count: 0 };
    prev.totalLv = Math.min(TRAIT_DEFS[s.trait].maxLv, prev.totalLv + s.lv);
    prev.count += 1;
    map.set(s.trait, prev);
  }
  return Array.from(map.values())
    .map((entry) => ({
      ...entry,
      def: TRAIT_DEFS[entry.traitId],
    }))
    .sort((a, b) => b.totalLv - a.totalLv);
}

export function computeCharStats(char, override = null) {
  const skills = override?.equippedSkills || char.equippedSkills;
  const sigils = override?.equippedSigils || char.equippedSigils;

  let atk = char.baseStats.atk + char.weapon.atk;
  let hp = char.baseStats.hp;
  let def = char.baseStats.def;
  let crit = char.baseStats.crit;
  let cdr = char.baseStats.cdr;
  let ougiRate = char.baseStats.ougiRate;

  // Skill stat passives
  for (const skId of skills) {
    const sk = char.allSkills.find((item) => item.id === skId);
    if (!sk || !sk.statBonus) continue;
    atk += sk.statBonus.atk || 0;
    hp += sk.statBonus.hp || 0;
    def += sk.statBonus.def || 0;
    crit += sk.statBonus.crit || 0;
    cdr += sk.statBonus.cdr || 0;
    ougiRate += sk.statBonus.ougiRate || 0;
  }

  // Stacked sigil traits
  const traits = computeAggregatedTraits(sigils);
  let traitPower = 0;
  for (const t of traits) {
    const bonus = t.def.statBonus(t.totalLv);
    atk += bonus.atk || 0;
    hp += bonus.hp || 0;
    def += bonus.def || 0;
    crit += bonus.crit || 0;
    cdr += bonus.cdr || 0;
    ougiRate += bonus.ougiRate || 0;
    traitPower += bonus.power || 0;
  }

  const power = Math.round(
    (atk * 3.15 +
      hp * 0.175 +
      def * 1.45 +
      crit * 58 +
      cdr * 45 +
      (ougiRate - 100) * 32 +
      traitPower * 0.48) * 0.8
  );

  return {
    atk: Math.round(atk),
    hp: Math.round(hp),
    def: Math.round(def),
    crit: Math.min(100, Math.round(crit)),
    cdr: +cdr.toFixed(1),
    ougiRate: Math.round(ougiRate),
    power,
    traits,
  };
}

export function computePartyTotalPower(state) {
  return state.partyIds.reduce((sum, id) => {
    const c = state.roster[id];
    return sum + (c ? computeCharStats(c).power : 0);
  }, 0);
}
