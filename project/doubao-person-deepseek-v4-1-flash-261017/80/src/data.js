// =========================================================
// 《浮空群岛传说》 game data
// =========================================================

export const ELEMENTS = {
  wind:  { key: 'wind',  name: '风', en: 'WIND',  color: '#63ead2', soft: 'rgba(99,234,210,.16)',  line: 'rgba(99,234,210,.62)',  dark: '#0b5c61', icon: 'wind' },
  fire:  { key: 'fire',  name: '火', en: 'FIRE',  color: '#ff7a4a', soft: 'rgba(255,122,74,.16)',  line: 'rgba(255,122,74,.64)',  dark: '#7d2817', icon: 'fire' },
  water: { key: 'water', name: '水', en: 'AQUA',  color: '#58bdff', soft: 'rgba(88,189,255,.16)',  line: 'rgba(88,189,255,.64)',  dark: '#164e8a', icon: 'water' },
  earth: { key: 'earth', name: '土', en: 'TERRA', color: '#e8b55e', soft: 'rgba(232,181,94,.17)',  line: 'rgba(232,181,94,.64)',  dark: '#6d4a1d', icon: 'earth' },
  light: { key: 'light', name: '光', en: 'LUX',   color: '#ffe58c', soft: 'rgba(255,229,140,.17)', line: 'rgba(255,229,140,.66)', dark: '#7d5d1a', icon: 'light' },
  dark:  { key: 'dark',  name: '暗', en: 'UMBRA', color: '#bb8eff', soft: 'rgba(187,142,255,.17)', line: 'rgba(187,142,255,.65)', dark: '#422772', icon: 'dark' },
};

export const RARITIES = {
  bronze: { key: 'bronze', name: '铜', en: 'BRONZE', color: '#d49361', hi: '#ffd0a6', dark: '#6b3a1b' },
  silver: { key: 'silver', name: '银', en: 'SILVER', color: '#d8e4f0', hi: '#ffffff', dark: '#516579' },
  gold:   { key: 'gold',   name: '金', en: 'GOLD',   color: '#ffd267', hi: '#fff4c9', dark: '#895610' },
};

export const WEAPON_TYPES = {
  sword:  { key: 'sword',  name: '单手剑', icon: 'sword' },
  spear:  { key: 'spear',  name: '长枪',   icon: 'spear' },
  staff:  { key: 'staff',  name: '法杖',   icon: 'staff' },
  axe:    { key: 'axe',    name: '大斧',   icon: 'axe' },
  blades: { key: 'blades', name: '双刀',   icon: 'blades' },
  guns:   { key: 'guns',   name: '双枪',   icon: 'guns' },
};

export const STAT_META = [
  { key: 'atk',  name: '攻击', icon: 'sword',  suffix: '' },
  { key: 'hp',   name: '生命', icon: 'heart',  suffix: '' },
  { key: 'crit', name: '暴击', icon: 'target', suffix: '%' },
  { key: 'spd',  name: '速度', icon: 'feather', suffix: '' },
];

export const TRAITS = {
  '锐意': { icon: 'slash',  template: '每级攻击 +60',         calc: lv => ({ atk: 60 * lv }) },
  '疾风': { icon: 'feather', template: '每级速度 +4',          calc: lv => ({ spd: 4 * lv }) },
  '守心': { icon: 'shield', template: '每级生命 +160',         calc: lv => ({ hp: 160 * lv }) },
  '破军': { icon: 'target', template: '每级暴击 +3%',          calc: lv => ({ crit: 3 * lv }) },
  '回响': { icon: 'link',   template: '每级攻击 +25、暴击 +1%', calc: lv => ({ atk: 25 * lv, crit: 1 * lv }) },
  '磐石': { icon: 'earth',  template: '每级生命 +100、攻击 +20', calc: lv => ({ hp: 100 * lv, atk: 20 * lv }) },
  '潮涌': { icon: 'water',  template: '每级攻击 +35、生命 +80',  calc: lv => ({ atk: 35 * lv, hp: 80 * lv }) },
  '焰心': { icon: 'fire',   template: '每级攻击 +30、暴击 +4%',  calc: lv => ({ atk: 30 * lv, crit: 4 * lv }) },
  '星辉': { icon: 'light',  template: '每级攻击 +45、速度 +2',   calc: lv => ({ atk: 45 * lv, spd: 2 * lv }) },
  '幽影': { icon: 'dark',   template: '每级暴击 +5%、速度 +3',   calc: lv => ({ crit: 5 * lv, spd: 3 * lv }) },
};

export function roman(n) {
  return ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][n] || String(n);
}

export function addStats(target, mods = {}) {
  for (const [k, v] of Object.entries(mods)) target[k] = (target[k] || 0) + v;
  return target;
}

export function sigilStats(sigil) {
  const trait = TRAITS[sigil.trait];
  return trait ? trait.calc(sigil.level) : {};
}

function skill(id, name, cd, icon, desc, stats, dmg = 0, extra = {}) {
  return { id, name, cd, icon, desc, stats, dmg, ...extra };
}

function makeSkills(charId, element, defs) {
  return defs.map(([key, name, cd, icon, desc, stats, dmg, extra]) =>
    skill(`${charId}-${key}`, name, cd, icon, desc, stats || {}, dmg || 0, extra || {})
  );
}

// ---------- 艾琳 · 风 · 单手剑 (full hand-authored kit) ----------
const ERIN_SKILLS = makeSkills('erin', 'wind', [
  ['s1', '风巡斩', 5, 'slash', '向前斩出回旋风刃，造成攻击力 180% 的风属性伤害，并回复连携值。', { atk: 60 }, 13200, { hit: 'normal' }],
  ['s2', '裂空回旋', 9, 'vortex', '旋身斩开气流，对范围内敌人造成 260% 风伤；命中时更容易打出暴击。', { atk: 40, crit: 2 }, 18800, { hit: 'crit' }],
  ['s3', '疾羽步', 12, 'feather', '借风疾行，短时间内提升自身速度与暴击，斩击附带风压。', { spd: 16, crit: 4 }, 7200, { hit: 'normal' }],
  ['s4', '守护之风', 16, 'ward', '为全队展开风之护盾，回复生命并减少所受伤害。', { hp: 420 }, 6500, { hit: 'normal' }],
  ['s5', '岚切', 7, 'gust', '凝聚两道风刃连续斩击，造成 230% 风属性伤害。', { atk: 90 }, 15400, { hit: 'normal' }],
  ['s6', '苍穹突', 14, 'sky', '跃向空中突进斩落，造成 320% 风伤并击退敌人。', { atk: 70, crit: 2 }, 20600, { hit: 'crit' }],
]);

// ---------- 罗克 · 火 · 长枪 ----------
const ROQUE_SKILLS = makeSkills('roque', 'fire', [
  ['s1', '炽焰突刺', 5, 'pierce', '枪尖凝起赤焰向前突刺，造成 190% 火属性伤害。', { atk: 70 }, 13600],
  ['s2', '燎原枪舞', 9, 'flameburst', '扫出一道扇形火浪，对前方敌人造成 250% 火伤。', { atk: 50, crit: 2 }, 18200],
  ['s3', '熔火意志', 13, 'heart', '燃起不屈战意，提升自身生命与攻击。', { hp: 380, atk: 40 }, 0],
  ['s4', '赤龙摆尾', 16, 'vortex', '回身重扫，击退周围敌人并留下灼烧。', { spd: 8, crit: 3 }, 16800],
  ['s5', '破阵长驱', 8, 'charge', '长枪贯阵直进，对直线上的敌人造成 220% 火伤。', { atk: 80 }, 16000],
  ['s6', '余烬护体', 15, 'shield', '以余烬护住要害，提升生命并减少受到的伤害。', { hp: 460 }, 0],
]);

// ---------- 希娅 · 水 · 法杖 ----------
const SHIA_SKILLS = makeSkills('shia', 'water', [
  ['s1', '潮汐箭', 5, 'water', '凝水成箭，造成 180% 水属性伤害，命中火属性弱点时效果提升。', { atk: 60 }, 14200],
  ['s2', '深渊涟漪', 10, 'tide', '在目标脚下展开水环，造成 250% 水伤并降低其速度。', { atk: 45, crit: 2 }, 19200],
  ['s3', '雾隐祝祷', 13, 'song', '咏唱潮汐祝祷，回复全队生命并提升速度。', { hp: 360, spd: 8 }, 0],
  ['s4', '寒流回环', 16, 'frost', '召来寒流回旋，造成多段水属性伤害。', { crit: 5 }, 17600],
  ['s5', '沧澜爆', 8, 'spark', '压缩水元素后引爆，造成 240% 水伤。', { atk: 80 }, 18000],
  ['s6', '海灵加护', 15, 'blessing', '海灵环绕全队，提升生命与暴击。', { hp: 420, crit: 2 }, 0],
]);

// ---------- 巴尔多 · 土 · 大斧 ----------
const BALDO_SKILLS = makeSkills('baldo', 'earth', [
  ['s1', '裂地斩', 6, 'quake', '重斧劈裂地面，造成 200% 土属性伤害。', { atk: 75 }, 13800],
  ['s2', '山崩冲锋', 10, 'charge', '挟山岳之势冲撞敌阵，造成 260% 土伤并击退。', { atk: 45, hp: 160 }, 18500],
  ['s3', '磐石壁垒', 14, 'barrier', '立于大地之上，大幅提升生命并替队友承受伤害。', { hp: 520 }, 0],
  ['s4', '巨神践踏', 17, 'earth', '重踏地面掀起岩脊，造成范围土属性伤害。', { atk: 60, crit: 2 }, 19000],
  ['s5', '断岳斧', 8, 'axe', '蓄力一斧劈落，造成 280% 土伤。', { atk: 90 }, 21000],
  ['s6', '大地回响', 15, 'shield', '大地脉动回复体力，提升生命与速度。', { hp: 380, spd: 4 }, 0],
]);

// ---------- 凛 · 暗 · 双刀 ----------
const RIN_SKILLS = makeSkills('rin', 'dark', [
  ['s1', '影袭', 4, 'shadowcut', '化作残影切入敌后，造成 170% 暗属性伤害。', { atk: 55, crit: 2 }, 12600],
  ['s2', '夜叉连斩', 8, 'slash', '双刀交错连斩，造成多段暗属性伤害。', { atk: 65, spd: 6 }, 17400],
  ['s3', '无光步', 12, 'feather', '融入阴影，大幅提升速度与暴击。', { spd: 18, crit: 5 }, 0],
  ['s4', '月蚀杀', 15, 'dark', '双刃划出蚀月，造成 300% 暗伤。', { atk: 70, crit: 3 }, 20400],
  ['s5', '瞬狱', 7, 'spark', '瞬息之间连斩三次，造成 210% 暗伤。', { atk: 85, spd: 4 }, 15200],
  ['s6', '暗幕', 16, 'shield', '张开暗幕遮蔽气息，提升生命与闪避。', { hp: 420, spd: 6 }, 0],
]);

// ---------- 薇奥拉 · 光 · 双枪 ----------
const VIOLA_SKILLS = makeSkills('viola', 'light', [
  ['s1', '星弹连射', 5, 'barrage', '双枪交替射出星弹，造成 180% 光属性伤害。', { atk: 60, spd: 3 }, 13200],
  ['s2', '圣光贯穿', 9, 'light', '凝聚晨星之光贯穿目标，造成 250% 光伤。', { atk: 50, crit: 3 }, 18400],
  ['s3', '晨星礼赞', 13, 'star', '以星辉礼赞全队，提升攻击与暴击。', { atk: 55, crit: 4 }, 0],
  ['s4', '光栅禁锢', 16, 'lock', '展开光栅束缚敌人，造成 230% 光伤。', { atk: 40, crit: 2 }, 17000],
  ['s5', '双星交错', 8, 'spark', '双枪交错射击，造成多段光属性伤害。', { atk: 75 }, 16600],
  ['s6', '极光帷幕', 15, 'blessing', '铺开极光帷幕守护队伍，提升生命与速度。', { hp: 380, spd: 6 }, 0],
]);

function makeSigils(charId, defs) {
  return defs.map(([trait, level, rarity], i) => ({
    id: `${charId}-sig-${i + 1}`,
    trait, level, rarity,
  }));
}

export const CHARACTERS = [
  {
    id: 'erin', name: '艾琳', en: 'ERIN', title: '逐风的空行者', element: 'wind', weapon: 'sword',
    rarity: 'gold', level: 42, exp: 2480, expMax: 3200,
    base: { atk: 1010, hp: 5820, crit: 16, spd: 96 },
    weaponObj: { name: '苍岚之刃', level: 40, rarity: 'gold', element: 'wind', stats: { atk: 260, hp: 350, crit: 4, spd: 6 }, effect: '风属性伤害 +12%，暴击时回复连携值。' },
    skills: ERIN_SKILLS,
    defaultSkills: ERIN_SKILLS.slice(0, 4).map(s => s.id),
    sigils: makeSigils('erin', [
      ['锐意', 3, 'gold'], ['疾风', 2, 'silver'], ['守心', 2, 'silver'], ['破军', 1, 'bronze'],
      ['回响', 2, 'silver'], ['锐意', 1, 'bronze'], ['磐石', 2, 'silver'], ['疾风', 1, 'bronze'],
    ]),
    defaultSigils: ['erin-sig-1', 'erin-sig-2', 'erin-sig-3', 'erin-sig-4'],
    ult: { name: '千风照海', subtitle: '终式', icon: 'vortex', desc: '万风归一，化作照亮云海的青色天光。' },
  },
  {
    id: 'roque', name: '罗克', en: 'ROQUE', title: '焚天的枪影', element: 'fire', weapon: 'spear',
    rarity: 'gold', level: 42, exp: 1800, expMax: 3200,
    base: { atk: 1100, hp: 6020, crit: 14, spd: 82 },
    weaponObj: { name: '熔星长枪', level: 40, rarity: 'gold', element: 'fire', stats: { atk: 290, hp: 280, crit: 3, spd: 2 }, effect: '火属性伤害 +10%，突刺类技能伤害提升。' },
    skills: ROQUE_SKILLS,
    defaultSkills: ROQUE_SKILLS.slice(0, 4).map(s => s.id),
    sigils: makeSigils('roque', [
      ['焰心', 3, 'gold'], ['锐意', 2, 'silver'], ['守心', 2, 'silver'], ['破军', 1, 'bronze'],
      ['回响', 2, 'silver'], ['焰心', 1, 'bronze'], ['磐石', 2, 'silver'], ['疾风', 1, 'bronze'],
    ]),
    defaultSigils: ['roque-sig-1', 'roque-sig-2', 'roque-sig-3', 'roque-sig-4'],
    ult: { name: '赤龙贯日', subtitle: '终式', icon: 'flameburst', desc: '枪出如龙，一线赤芒贯穿天穹。' },
  },
  {
    id: 'shia', name: '希娅', en: 'SHIA', title: '潮汐的咏者', element: 'water', weapon: 'staff',
    rarity: 'gold', level: 41, exp: 2260, expMax: 3000,
    base: { atk: 1050, hp: 5480, crit: 18, spd: 90 },
    weaponObj: { name: '潮汐法杖', level: 38, rarity: 'gold', element: 'water', stats: { atk: 260, hp: 220, crit: 4, spd: 5 }, effect: '水属性伤害 +15%，对火属性弱点伤害提升。' },
    skills: SHIA_SKILLS,
    defaultSkills: SHIA_SKILLS.slice(0, 4).map(s => s.id),
    sigils: makeSigils('shia', [
      ['潮涌', 3, 'gold'], ['星辉', 2, 'silver'], ['守心', 2, 'silver'], ['破军', 1, 'bronze'],
      ['回响', 2, 'silver'], ['潮涌', 1, 'bronze'], ['疾风', 2, 'silver'], ['守心', 1, 'bronze'],
    ]),
    defaultSigils: ['shia-sig-1', 'shia-sig-2', 'shia-sig-3', 'shia-sig-4'],
    ult: { name: '深渊回响', subtitle: '终式', icon: 'tide', desc: '云海倒悬，深潮自天穹倾落。' },
  },
  {
    id: 'baldo', name: '巴尔多', en: 'BALDO', title: '裂岳的守卫', element: 'earth', weapon: 'axe',
    rarity: 'silver', level: 40, exp: 920, expMax: 2900,
    base: { atk: 1140, hp: 6820, crit: 12, spd: 74 },
    weaponObj: { name: '裂岳巨斧', level: 38, rarity: 'silver', element: 'earth', stats: { atk: 280, hp: 420, crit: 2, spd: 0 }, effect: '受到伤害时获得护盾，生命越低护盾越强。' },
    skills: BALDO_SKILLS,
    defaultSkills: BALDO_SKILLS.slice(0, 4).map(s => s.id),
    sigils: makeSigils('baldo', [
      ['磐石', 3, 'gold'], ['守心', 2, 'silver'], ['锐意', 2, 'silver'], ['破军', 1, 'bronze'],
      ['回响', 2, 'silver'], ['磐石', 1, 'bronze'], ['守心', 1, 'bronze'], ['疾风', 1, 'bronze'],
    ]),
    defaultSigils: ['baldo-sig-1', 'baldo-sig-2', 'baldo-sig-3', 'baldo-sig-4'],
    ult: { name: '大地裂冠', subtitle: '终式', icon: 'quake', desc: '巨斧撼动地脉，山岳为之低头。' },
  },
  {
    id: 'rin', name: '凛', en: 'RIN', title: '无光的刃影', element: 'dark', weapon: 'blades',
    rarity: 'gold', level: 41, exp: 1300, expMax: 3000,
    base: { atk: 1130, hp: 5620, crit: 22, spd: 102 },
    weaponObj: { name: '夜雀双刃', level: 41, rarity: 'gold', element: 'dark', stats: { atk: 300, hp: 240, crit: 6, spd: 8 }, effect: '从背后命中时暴击率提升，击杀后重置位移。' },
    skills: RIN_SKILLS,
    defaultSkills: RIN_SKILLS.slice(0, 4).map(s => s.id),
    sigils: makeSigils('rin', [
      ['幽影', 3, 'gold'], ['疾风', 2, 'silver'], ['锐意', 2, 'silver'], ['破军', 1, 'bronze'],
      ['回响', 2, 'silver'], ['幽影', 1, 'bronze'], ['疾风', 1, 'bronze'], ['守心', 2, 'silver'],
    ]),
    defaultSigils: ['rin-sig-1', 'rin-sig-2', 'rin-sig-3', 'rin-sig-4'],
    ult: { name: '蚀月无光', subtitle: '终式', icon: 'shadowcut', desc: '刀光吞没月色，万物归于寂静。' },
  },
  {
    id: 'viola', name: '薇奥拉', en: 'VIOLA', title: '晨星的射手', element: 'light', weapon: 'guns',
    rarity: 'silver', level: 40, exp: 760, expMax: 2900,
    base: { atk: 1020, hp: 5460, crit: 20, spd: 98 },
    weaponObj: { name: '晨星双铳', level: 39, rarity: 'silver', element: 'light', stats: { atk: 270, hp: 260, crit: 5, spd: 6 }, effect: '连续命中同一目标时，光属性伤害逐层提升。' },
    skills: VIOLA_SKILLS,
    defaultSkills: VIOLA_SKILLS.slice(0, 4).map(s => s.id),
    sigils: makeSigils('viola', [
      ['星辉', 3, 'gold'], ['疾风', 2, 'silver'], ['守心', 2, 'silver'], ['破军', 1, 'bronze'],
      ['回响', 2, 'silver'], ['星辉', 1, 'bronze'], ['疾风', 1, 'bronze'], ['锐意', 2, 'silver'],
    ]),
    defaultSigils: ['viola-sig-1', 'viola-sig-2', 'viola-sig-3', 'viola-sig-4'],
    ult: { name: '辉世断罪', subtitle: '终式', icon: 'star', desc: '双星交汇，一道晨光裁决暗夜。' },
  },
];

export const CHAR_BY_ID = Object.fromEntries(CHARACTERS.map(c => [c.id, c]));
export const CANONICAL_TEAM = ['erin', 'roque', 'shia', 'baldo'];

export function getSkill(char, skillId) {
  return char.skills.find(s => s.id === skillId) || char.skills[0];
}
export function getSigil(char, sigilId) {
  return char.sigils.find(s => s.id === sigilId) || char.sigils[0];
}

export function aggregateTraits(sigils) {
  const map = new Map();
  for (const s of sigils) {
    if (!s) continue;
    if (!map.has(s.trait)) map.set(s.trait, { trait: s.trait, level: 0, count: 0, rarity: s.rarity });
    const row = map.get(s.trait);
    row.level += s.level;
    row.count += 1;
    if (['bronze', 'silver', 'gold'].indexOf(s.rarity) > ['bronze', 'silver', 'gold'].indexOf(row.rarity)) row.rarity = s.rarity;
  }
  return Array.from(map.values());
}

export function calcCharStats(char, loadout) {
  const skillIds = loadout?.skills || char.defaultSkills;
  const sigilIds = loadout?.sigils || char.defaultSigils;
  const stats = { ...char.base };
  addStats(stats, char.weaponObj.stats);
  for (const id of skillIds) addStats(stats, getSkill(char, id).stats);
  const sigils = sigilIds.map(id => getSigil(char, id));
  for (const s of sigils) addStats(stats, sigilStats(s));
  return stats;
}

export function calcPower(stats) {
  return Math.round(stats.atk * 1.55 + stats.hp * 0.12 + stats.crit * 16 + stats.spd * 3.4);
}

export function getCharBuild(char, loadout) {
  const skills = (loadout?.skills || char.defaultSkills).map(id => getSkill(char, id));
  const sigils = (loadout?.sigils || char.defaultSigils).map(id => getSigil(char, id));
  const stats = calcCharStats(char, loadout);
  return { skills, sigils, stats, power: calcPower(stats), traits: aggregateTraits(sigils) };
}

export function defaultLoadouts() {
  const out = {};
  for (const c of CHARACTERS) out[c.id] = { skills: [...c.defaultSkills], sigils: [...c.defaultSigils] };
  return out;
}

export function teamPower(teamIds, loadouts) {
  return teamIds.reduce((sum, id) => {
    const c = CHAR_BY_ID[id];
    return sum + (c ? calcPower(calcCharStats(c, loadouts?.[id])) : 0);
  }, 0);
}

export function teamPowerBreakdown(teamIds, loadouts) {
  return teamIds.map(id => {
    const c = CHAR_BY_ID[id];
    const stats = calcCharStats(c, loadouts?.[id]);
    return { id, char: c, power: calcPower(stats), stats };
  });
}

// ---------- Quests ----------
export const DIFFICULTY_ORDER = ['normal', 'hard', 'extreme', 'legend'];
export const DIFFICULTIES = {
  normal:  { key: 'normal',  name: '普通', en: 'NORMAL',  color: '#86d8a9', deep: '#1b5a42', rec: 6600,  mark: 1 },
  hard:    { key: 'hard',    name: '困难', en: 'HARD',    color: '#72c2ff', deep: '#1a4c7a', rec: 11200, mark: 2 },
  extreme: { key: 'extreme', name: '极难', en: 'EXTREME', color: '#ffbd61', deep: '#7b3e16', rec: 16800, mark: 3 },
  legend:  { key: 'legend',  name: '传说', en: 'LEGEND',  color: '#ff8774', deep: '#7e241b', rec: 21400, mark: 4 },
};

export const MISSION_TYPES = {
  '讨伐': { icon: 'boss',  color: '#ff8a5e' },
  '调查': { icon: 'eye',   color: '#72c7ff' },
  '护送': { icon: 'shield', color: '#86d8a9' },
  '强袭': { icon: 'bolt',  color: '#ffd267' },
};

export const ITEMS = {
  ember_core:     { id: 'ember_core',     name: '龙焰核心',   icon: 'gem',    rarity: 'gold',   desc: '焰冠龙伊格瑞斯灼热的心脏。' },
  wind_emblem:    { id: 'wind_emblem',    name: '苍岚徽记',   icon: 'badge',  rarity: 'gold',   desc: '可解锁风属性高阶徽印。' },
  dragon_scale:   { id: 'dragon_scale',   name: '天渊逆鳞',   icon: 'scale',  rarity: 'gold',   desc: '天渊兽的逆鳞，稀有锻造素材。' },
  lava_scale:     { id: 'lava_scale',     name: '熔岩鳞片',   icon: 'scale',  rarity: 'silver', desc: '仍带着余温的赤红鳞片。' },
  wind_scroll:    { id: 'wind_scroll',    name: '风语卷轴',   icon: 'scroll', rarity: 'silver', desc: '记载古老风术的技能卷轴。' },
  star_sand:      { id: 'star_sand',      name: '星砂',       icon: 'spark',  rarity: 'silver', desc: '在云海边缘凝结的微光砂砾。' },
  coin:           { id: 'coin',           name: '金币',       icon: 'coin',   rarity: 'silver', desc: '空行者之间通行的货币。' },
  refined_ore:    { id: 'refined_ore',    name: '精炼矿石',   icon: 'ore',    rarity: 'bronze', desc: '可用于强化武器的基础矿石。' },
  ash:            { id: 'ash',            name: '火山灰',     icon: 'drop',   rarity: 'bronze', desc: '熔岩岛常见的炼金材料。' },
  windherb:       { id: 'windherb',       name: '风铃草',     icon: 'herb',   rarity: 'bronze', desc: '生长在浮空岛边缘的药草。' },
  ember_crystal:  { id: 'ember_crystal',  name: '熔火结晶',   icon: 'gem',    rarity: 'silver', desc: '凝固的熔岩精华。' },
  gear:           { id: 'gear',           name: '古旧齿轮',   icon: 'settings', rarity: 'bronze', desc: '飞空艇维修用的旧零件。' },
};

function reward(itemId, qty) {
  return { ...ITEMS[itemId], qty };
}

const BOSS = {
  title: '天渊兽',
  name: '焰冠龙 伊格瑞斯',
  element: 'fire',
  weakness: 'water',
};

function makeMission(id, difficulty, name, type, location, recommend, mainReward, rewards, objective, bossLevel) {
  return {
    id, difficulty, name, type, location, recommend,
    typeIcon: MISSION_TYPES[type].icon,
    mainReward: { ...ITEMS[mainReward[0]], qty: mainReward[1] },
    rewards: rewards.map(([itemId, qty]) => reward(itemId, qty)),
    objective,
    boss: { ...BOSS, level: bossLevel },
  };
}

export const MISSIONS = [
  // 普通
  makeMission('normal-mine', 'normal', '熔岩矿道的异响', '调查', '火山岛 · 外围矿道', 6600,
    ['refined_ore', 8], [['refined_ore', 8], ['ash', 12], ['coin', 1800]],
    '调查矿道深处的灼热震源，清理徘徊的熔岩生物，并回收散落的熔火结晶。', 32),
  makeMission('normal-vein', 'normal', '灼热矿脉的试炼', '讨伐', '火山岛 · 东侧熔脉', 6900,
    ['windherb', 6], [['windherb', 6], ['ember_crystal', 2], ['coin', 2200]],
    '击退盘踞在矿脉入口的天渊兽眷属，为采矿队重新打开通往熔炉的道路。', 34),
  makeMission('normal-vanguard', 'normal', '熔岩竞技场的先阵', '强袭', '火山岛 · 外环', 7200,
    ['gear', 4], [['gear', 4], ['refined_ore', 10], ['ash', 8]],
    '在熔岩竞技场外环完成快速突破，摧毁三处灼热喷口并带回敌方布防图。', 36),
  // 困难
  makeMission('hard-cloud', 'hard', '赤云蔽日', '讨伐', '火山岛 · 熔岩回廊', 11000,
    ['lava_scale', 3], [['lava_scale', 3], ['ember_crystal', 4], ['coin', 4200]],
    '穿过被赤云笼罩的熔岩回廊，阻止焰冠龙伊格瑞斯的吐息继续污染云海。', 42),
  makeMission('hard-shadow', 'hard', '灼冠之影', '调查', '火山岛 · 熔炉上层', 11400,
    ['wind_scroll', 1], [['wind_scroll', 1], ['star_sand', 3], ['lava_scale', 2]],
    '追踪熔炉上层的灼热投影，查明天渊兽力量外溢的源头并取回观测记录。', 44),
  makeMission('hard-bridge', 'hard', '断桥上的守望', '护送', '火山岛 · 断桥栈道', 11900,
    ['ember_crystal', 5], [['ember_crystal', 5], ['star_sand', 2], ['coin', 4800]],
    '护送空行者测绘队穿过断桥栈道，在余烬风暴降临前抵达观测点。', 46),
  // 极难
  makeMission('extreme-surge', 'extreme', '炽潮逆涌', '强袭', '火山岛 · 熔脉深处', 16200,
    ['lava_scale', 5], [['lava_scale', 5], ['wind_scroll', 1], ['star_sand', 4]],
    '趁熔脉逆涌时突入深处，破坏三座灼核，削弱焰冠龙伊格瑞斯的护体烈焰。', 48),
  makeMission('extreme-roar', 'extreme', '熔炉之巅的咆哮', '讨伐', '火山岛 · 熔岩竞技场', 16800,
    ['ember_core', 1], [['ember_core', 1], ['lava_scale', 3], ['wind_scroll', 1]],
    '在熔岩竞技场正面讨伐苏醒的天渊兽「焰冠龙 伊格瑞斯」，以水属性压制它的焰冠，终结熔炉之巅的咆哮。', 50),
  makeMission('extreme-heart', 'extreme', '不灭的炉心', '讨伐', '火山岛 · 炉心祭坛', 17400,
    ['dragon_scale', 1], [['dragon_scale', 1], ['ember_crystal', 6], ['coin', 7600]],
    '深入炉心祭坛，在高温与超载的夹击中持续压制焰冠龙伊格瑞斯，阻止它重塑冠冕。', 52),
  // 传说
  makeMission('legend-crown', 'legend', '焰冠之下', '讨伐', '火山岛 · 熔岩竞技场', 20600,
    ['ember_core', 2], [['ember_core', 2], ['dragon_scale', 1], ['wind_emblem', 1]],
    '在传说难度下再度挑战焰冠龙伊格瑞斯。它的每次咆哮都会令全场进入超载，唯有连锁奥义才能撕开破绽。', 58),
  makeMission('legend-resonance', 'legend', '群岛共鸣', '强袭', '浮空群岛 · 天穹裂谷', 21400,
    ['star_sand', 8], [['star_sand', 8], ['dragon_scale', 1], ['wind_scroll', 2]],
    '限时清剿天穹裂谷的灼热裂隙，在群岛灵脉失衡前重新稳住浮空航路。', 60),
  makeMission('legend-uncrowned', 'legend', '传说讨伐 · 无冠之焰', '讨伐', '火山岛 · 云顶王座', 22200,
    ['wind_emblem', 1], [['wind_emblem', 1], ['dragon_scale', 2], ['ember_core', 1]],
    '传说中最艰难的一战。面对褪去冠冕、彻底解放天渊之力的焰冠龙伊格瑞斯，打出属于晨星号的终结一击。', 65),
];

export const MISSION_BY_ID = Object.fromEntries(MISSIONS.map(m => [m.id, m]));
export const DEMO_MISSION_ID = 'extreme-roar';
export const DEMO_DIFFICULTY = 'extreme';
export const SORTIE_MISSION = MISSION_BY_ID[DEMO_MISSION_ID];

// ---------- Story / Glossary ----------
export const GLOSSARY = {
  '晨星号': { reading: 'MORNING STAR', en: 'THE AIRSHIP', text: '空行者小队「晨星」的飞空艇。船首像是一枚朝向东方的金色星盘，能借浮空群岛之间的上升气流远航。' },
  '云海': { reading: 'SEA OF CLOUDS', en: 'THE CLOUD SEA', text: '浮空群岛之下无边无际的云层。传说云海最深处并非虚空，而是一片没有人见过的大地。' },
  '天渊兽': { reading: 'ABYSSAL BEAST', en: 'ANCIENT TITAN', text: '沉睡在群岛深处的远古巨兽。它们以岛屿灵脉为食，一旦苏醒，就会令整片浮空群岛的平衡崩坏。' },
  '空行者': { reading: 'SKYWALKER', en: 'VOYAGER OF THE SKY', text: '驾驶飞空艇穿行于群岛之间、接受委托讨伐天渊兽的人。每一位空行者都以自己的航路为荣。' },
  '浮空群岛': { reading: 'FLOATING ISLES', en: 'THE SKY ARCHIPELAGO', text: '漂浮在无垠云海之上的成千上万座岛屿。岛与岛之间没有陆路，唯有用风帆与星盘丈量天空。' },
  '飞空艇': { reading: 'AIRSHIP', en: 'VESSEL OF THE WIND', text: '依靠风帆、浮空石与星盘航行的天空船。一艘可靠的飞空艇，是空行者最珍视的伙伴。' },
  '焰冠龙 伊格瑞斯': { reading: 'IGNIS, THE FLAME-CROWNED', en: 'CALAMITY OF THE FORGE', text: '苏醒于火山岛熔炉之巅的天渊兽，火属性，弱点是水。它头顶的焰冠会随着怒气化为超载的烈焰。' },
  '连携时刻': { reading: 'LINK TIME', en: 'BOND AWAKENING', text: '全队连携值达到 100% 后触发的强化状态。此刻敌人的动作变慢，全队攻击与技能回转得到提升。' },
};

export const STORY = {
  prologue: { label: '序章', name: '云海上的晨星', en: 'PROLOGUE · THE MORNING STAR' },
  chapter: { no: '第一章', noEn: 'CHAPTER I', title: '风起熔炉之巅', en: 'THE ROAR ABOVE THE FORGE' },
  lines: [
    { speaker: 'erin', text: '「晨星号」的帆已经吃满了风。各位，云海之下，真的有传说里的大地吗？' },
    { speaker: 'roque', text: '先别管传说。火山岛的天渊兽已经苏醒，熔炉之巅的咆哮，连这里都听得见。' },
    { speaker: 'shia', text: '水元素在躁动……它在呼唤我们。焰冠龙 伊格瑞斯，正等着有人去熄灭它的冠冕。' },
    { speaker: 'erin', text: '我们是空行者，驾驶飞空艇往来群岛、讨伐天渊兽——这就是我们的航路。' },
    { speaker: 'narrator', text: '那么，接下委托吧。让浮空群岛重新听见晨星号的风帆声。' },
  ],
  speakers: {
    erin:     { name: '艾琳', en: 'ERIN', role: '逐风的空行者', charId: 'erin' },
    roque:    { name: '罗克', en: 'ROQUE', role: '焚天的枪影', charId: 'roque' },
    shia:     { name: '希娅', en: 'SHIA', role: '潮汐的咏者', charId: 'shia' },
    baldo:    { name: '巴尔多', en: 'BALDO', role: '裂岳的守卫', charId: 'baldo' },
    narrator: { name: '旁白', en: 'CHRONICLE', role: '浮空群岛纪行', charId: null },
  },
};

// ---------- Ultimate data ----------
export const ULT_DATA = {
  erin:  { name: '千风照海', call: '终式', element: 'wind',  icon: 'vortex',    damage: 84260, kind: 'crit' },
  roque: { name: '赤龙贯日', call: '终式', element: 'fire',  icon: 'flameburst', damage: 79520, kind: 'normal' },
  shia:  { name: '深渊回响', call: '终式', element: 'water', icon: 'tide',      damage: 96800, kind: 'weak' },
  baldo: { name: '大地裂冠', call: '终式', element: 'earth', icon: 'quake',     damage: 88400, kind: 'crit' },
};

export const FINISHERS = {
  wind:  { name: '岚龙断空', element: 'wind',  damage: 246800, icon: 'wind' },
  fire:  { name: '赤煌天坠', element: 'fire',  damage: 246800, icon: 'fire' },
  water: { name: '沧溟潮葬', element: 'water', damage: 246800, icon: 'water' },
  earth: { name: '磐岳崩天', element: 'earth', damage: 246800, icon: 'earth' },
  light: { name: '辉世断罪', element: 'light', damage: 246800, icon: 'light' },
  dark:  { name: '蚀月无光', element: 'dark',  damage: 246800, icon: 'dark' },
};

// ---------- Results ----------
export const RESULTS = {
  rankScale: ['C', 'B', 'A', 'S', 'S+'],
  rank: 'S+',
  clearTime: '04:18',
  clearTimeEn: 'CLEAR TIME',
  missionId: DEMO_MISSION_ID,
  contributions: [
    { charId: 'erin',  value: 286400, note: '风伤输出 · 连携发起' },
    { charId: 'shia',  value: 192600, note: '弱点克制 · 水属性爆发' },
    { charId: 'roque', value: 174800, note: '连续压制 · 超载削减' },
    { charId: 'baldo', value: 132900, note: '前线承伤 · 破防追击' },
  ],
  exp: [
    { charId: 'erin',  gain: 2480, before: 42, after: 43, beforeExp: 2480, max: 3200, levelUp: true },
    { charId: 'shia',  gain: 2010, before: 41, after: 42, beforeExp: 2260, max: 3000, levelUp: true },
    { charId: 'roque', gain: 1860, before: 42, after: 42, beforeExp: 1800, max: 3200, levelUp: false },
    { charId: 'baldo', gain: 1540, before: 40, after: 40, beforeExp: 920,  max: 2900, levelUp: false },
  ],
  chests: [
    {
      tier: 'bronze', label: '铜宝箱', title: 'BRONZE CHEST', openAt: 4.15, lootAt: 4.55,
      items: [ { ...ITEMS.refined_ore, qty: 6 }, { ...ITEMS.ash, qty: 12 } ],
    },
    {
      tier: 'silver', label: '银宝箱', title: 'SILVER CHEST', openAt: 5.25, lootAt: 5.65,
      items: [ { ...ITEMS.lava_scale, qty: 3 }, { ...ITEMS.wind_scroll, qty: 1 } ],
    },
    {
      tier: 'gold', label: '金宝箱', title: 'GOLDEN CHEST', openAt: 6.35, lootAt: 6.80, grand: true,
      items: [ { ...ITEMS.ember_core, qty: 1 }, { ...ITEMS.wind_emblem, qty: 1 }, { ...ITEMS.coin, qty: 8000 } ],
    },
  ],
  totalDamage: 595780,
};

export const RANK_THRESHOLDS = { C: 0, B: 1, A: 2, S: 3, 'S+': 4 };