/* 《浮空群岛传说》 Reactive State, Stat/Power Engine & Deterministic RNG */
import { HEROES, SKILL_POOL, SIGIL_POOL, QUESTS } from './data.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SCREEN_ORDER = ['title', 'story', 'quest', 'formation', 'battle', 'ultimate', 'result'];

export function createInitialState() {
  const loadouts = {};
  for (const h of HEROES) {
    loadouts[h.id] = {
      skills: [...h.defaultSkills],
      sigils: [...h.defaultSigils],
    };
  }
  return {
    screen: 'title',
    prevScreen: 'title',
    exportMode: false,
    tourActive: false,
    dirOpen: false,
    settingsOpen: false,
    settings: {
      bgm: 78,
      sfx: 85,
      motion: 'full',
      langHint: 'zh-en',
    },

    // Title
    titleMenuOpen: false,
    titleSelectedIdx: 0,

    // Story
    storyMode: 'dialogue', // 'dialogue' | 'chapter'
    storyLineIdx: 0,
    storyCharProgress: 999,
    storyAuto: false,
    storyFast: false,
    storyGlossaryTerm: null,
    storyChapterProgress: 0,

    // Quest Counter
    questTier: 'extreme',
    selectedQuestId: 'q-e1',

    // Formation & Growth
    party: ['eileen', 'rock', 'thea', 'bardo'],
    swapSlotIdx: null,
    detailHeroId: null,
    detailPickMode: 'skill', // 'skill' | 'sigil'
    detailSlotIdx: 0,
    detailHoverCandidateId: null,
    loadouts,

    // Result summary synced from Battle
    lastClearTime: 198.42, // 03:18.42
    lastRank: 'S+',
    lastContrib: null,
    resultTime: 0,
    resultSkipped: false,
  };
}

export function getHero(id) {
  return HEROES.find((h) => h.id === id) || HEROES[0];
}

export function getSkill(heroId, skillId) {
  const pool = SKILL_POOL[heroId] || [];
  return pool.find((s) => s.id === skillId) || pool[0];
}

export function getSigil(sigilId) {
  return SIGIL_POOL.find((s) => s.id === sigilId) || SIGIL_POOL[0];
}

export function getSelectedQuest(state) {
  return QUESTS.find((q) => q.id === state.selectedQuestId) || QUESTS[4];
}

/** Calculate full hero stats & stacked sigil traits with optional candidate preview override */
export function computeHeroStats(heroId, loadout, override = null) {
  const hero = getHero(heroId);
  const skills = [...loadout.skills];
  const sigils = [...loadout.sigils];

  if (override && override.type === 'skill' && override.candidateId) {
    skills[override.slotIdx] = override.candidateId;
  }
  if (override && override.type === 'sigil' && override.candidateId) {
    sigils[override.slotIdx] = override.candidateId;
  }

  let atk = hero.baseAtk;
  let hp = hero.baseHp;
  let def = hero.baseDef;
  let crit = hero.baseCrit;
  let critDmg = hero.baseCritDmg;
  let brk = hero.baseBrk;
  let ultRate = hero.baseUltRate;
  let skillPowerSum = 0;

  for (const sid of skills) {
    const sk = getSkill(heroId, sid);
    atk += sk.atkBonus || 0;
    hp += sk.hpBonus || 0;
    crit += sk.critBonus || 0;
    skillPowerSum += sk.power || 0;
  }

  const traitMap = new Map();
  for (const gid of sigils) {
    const sg = getSigil(gid);
    atk += sg.atk || 0;
    hp += sg.hp || 0;
    crit += sg.crit || 0;
    critDmg += sg.critDmg || 0;
    brk += sg.brk || 0;
    ultRate += sg.ultRate || 0;

    const prev = traitMap.get(sg.trait) || { trait: sg.trait, level: 0, max: sg.max, count: 0 };
    prev.level += sg.level;
    prev.max = Math.max(prev.max, sg.max);
    prev.count += 1;
    traitMap.set(sg.trait, prev);
  }

  // Stacked trait bonus multiplier preview (calibrated ~4,700-5,200 per hero => ~19,500 squad vs 18,500 Extreme quest)
  const traits = Array.from(traitMap.values()).sort((a, b) => b.level - a.level);
  const power = Math.round(
    (atk * 1.68 + hp * 0.085 + def * 0.52 + crit * 14 + critDmg * 4.2 + brk * 5.6 + ultRate * 2.1 + skillPowerSum * 0.24) * 0.655
  );

  return {
    atk: Math.round(atk),
    hp: Math.round(hp),
    def: Math.round(def),
    crit: Number(crit.toFixed(1)),
    critDmg: Math.round(critDmg),
    brk: Math.round(brk),
    ultRate: Math.round(ultRate),
    power,
    traits,
    skills,
    sigils,
  };
}

export function computePartyPower(state) {
  return state.party.reduce((sum, hid) => sum + computeHeroStats(hid, state.loadouts[hid]).power, 0);
}

export function formatNum(n) {
  return Math.round(n).toLocaleString('en-US');
}

export function formatClock(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  const cs = Math.floor((s - Math.floor(s)) * 100);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function formatClockShort(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function easeOutCubic(x) {
  const t = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - t, 3);
}

export function easeInOutCubic(x) {
  const t = Math.max(0, Math.min(1, x));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
