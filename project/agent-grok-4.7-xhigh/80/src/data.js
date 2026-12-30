/** Game data for 浮空群岛传说 UI demo */

export const ELEMENTS = {
  fire:  { id: 'fire',  name: '火', en: 'FIRE',  color: '#ff5a2a', glow: '#ffb089' },
  water: { id: 'water', name: '水', en: 'WATER', color: '#2eb6e0', glow: '#9be4ff' },
  earth: { id: 'earth', name: '土', en: 'EARTH', color: '#d4a24a', glow: '#f0d59a' },
  wind:  { id: 'wind',  name: '风', en: 'WIND',  color: '#3dcc8a', glow: '#9aefc4' },
  light: { id: 'light', name: '光', en: 'LIGHT', color: '#ffe08a', glow: '#fff6cc' },
  dark:  { id: 'dark',  name: '暗', en: 'DARK',  color: '#b06ae8', glow: '#ddb4ff' },
};

export const RARITY = {
  copper: { id: 'copper', name: '铜', color: '#c47a3a', glow: '#e8b07a' },
  silver: { id: 'silver', name: '银', color: '#c5d0dc', glow: '#eef3f8' },
  gold:   { id: 'gold',   name: '金', color: '#f0c14a', glow: '#ffe9a0' },
};

export const WEAPONS = {
  sword:    { id: 'sword',    name: '单手剑' },
  spear:    { id: 'spear',    name: '长枪' },
  staff:    { id: 'staff',    name: '法杖' },
  axe:      { id: 'axe',      name: '大斧' },
  dualblade:{ id: 'dualblade',name: '双刀' },
  dualgun:  { id: 'dualgun',  name: '双枪' },
};

export const SKILLS = {
  galeSlash:   { id: 'galeSlash',   name: '疾风斩',     cd: 6,  elem: 'wind',  desc: '向前挥出两道风刃，对直线敌人造成风属性伤害。' },
  skyFang:     { id: 'skyFang',     name: '空牙突',     cd: 10, elem: 'wind',  desc: '化作疾风突进，贯穿路径上的敌人并小幅积蓄奥义。' },
  emeraldSpin: { id: 'emeraldSpin', name: '翠岚回旋',   cd: 14, elem: 'wind',  desc: '旋身释放岚环，击退近身敌人并提升自身闪避。' },
  windWard:    { id: 'windWard',    name: '风语守护',   cd: 18, elem: 'wind',  desc: '为全队张开风障，短时间降低所受伤害。' },
  riftFlash:   { id: 'riftFlash',   name: '裂空一闪',   cd: 12, elem: 'wind',  desc: '瞬步斩击，暴击时额外削减首领模式槽。' },
  flameLance:  { id: 'flameLance',  name: '炎枪突刺',   cd: 7,  elem: 'fire',  desc: '长枪贯入，附加灼烧并积蓄连携值。' },
  blazeSweep:  { id: 'blazeSweep',  name: '燎原横扫',   cd: 11, elem: 'fire',  desc: '横扫前方，对超载中的敌人伤害提升。' },
  tideBolt:    { id: 'tideBolt',    name: '潮汐弹',     cd: 5,  elem: 'water', desc: '射出水弹，对火属性敌人造成弱点伤害。' },
  mistVeil:    { id: 'mistVeil',    name: '雾纱治愈',   cd: 16, elem: 'water', desc: '治疗生命最低的队员，并清除一层灼烧。' },
  quakeAxe:    { id: 'quakeAxe',    name: '裂地斧',     cd: 8,  elem: 'earth', desc: '重劈地面，短暂迟缓敌人动作。' },
  stoneWall:   { id: 'stoneWall',   name: '岩壁架势',   cd: 15, elem: 'earth', desc: '进入防御架势，大幅降低自身受伤。' },
  nightCut:    { id: 'nightCut',    name: '夜裂双闪',   cd: 6,  elem: 'dark',  desc: '双刀交错，连续两次暗属性斩击。' },
  lumenShot:   { id: 'lumenShot',   name: '辉光连射',   cd: 7,  elem: 'light', desc: '双枪点射，命中后提升全队奥义获取。' },
};

export const SIGILS = {
  atk3:   { id: 'atk3',   trait: '攻击强化', lv: 3, stat: 'atk',  val: 48 },
  hp2:    { id: 'hp2',    trait: '生命强化', lv: 2, stat: 'hp',   val: 320 },
  crit4:  { id: 'crit4',  trait: '暴击强化', lv: 4, stat: 'crit', val: 8 },
  cdr2:   { id: 'cdr2',   trait: '冷却缩减', lv: 2, stat: 'cdr',  val: 6 },
  burst3: { id: 'burst3', trait: '奥义充能', lv: 3, stat: 'burst',val: 12 },
  link1:  { id: 'link1',  trait: '连携加速', lv: 1, stat: 'link', val: 5 },
  atk2:   { id: 'atk2',   trait: '攻击强化', lv: 2, stat: 'atk',  val: 32 },
  hp3:    { id: 'hp3',    trait: '生命强化', lv: 3, stat: 'hp',   val: 480 },
  crit2:  { id: 'crit2',  trait: '暴击强化', lv: 2, stat: 'crit', val: 4 },
  burst1: { id: 'burst1', trait: '奥义充能', lv: 1, stat: 'burst',val: 4 },
};

export const CHARACTERS = {
  ailin: {
    id: 'ailin', name: '艾琳', weapon: 'sword', elem: 'wind',
    lv: 42, exp: 0.62, power: 8420,
    hp: 4860, atk: 612, crit: 18, def: 240,
    weaponName: '翠风细剑·岚切', weaponLv: 40, weaponElem: 'wind',
    skills: ['galeSlash', 'skyFang', 'emeraldSpin', 'windWard'],
    skillPool: ['galeSlash', 'skyFang', 'emeraldSpin', 'windWard', 'riftFlash'],
    sigils: ['atk3', 'crit4', 'burst3', 'link1', 'hp2'],
    sigilPool: ['atk3', 'crit4', 'burst3', 'link1', 'hp2', 'cdr2', 'atk2', 'hp3'],
    burstName: '天穹裂空斩',
    portrait: 'A',
  },
  luoke: {
    id: 'luoke', name: '罗克', weapon: 'spear', elem: 'fire',
    lv: 41, exp: 0.44, power: 8180,
    hp: 5120, atk: 648, crit: 12, def: 268,
    weaponName: '赤脊长枪·熔牙', weaponLv: 39, weaponElem: 'fire',
    skills: ['flameLance', 'blazeSweep', 'quakeAxe', 'stoneWall'],
    skillPool: ['flameLance', 'blazeSweep', 'quakeAxe', 'stoneWall'],
    sigils: ['atk2', 'hp3', 'crit2', 'burst1'],
    sigilPool: ['atk2', 'hp3', 'crit2', 'burst1', 'cdr2'],
    burstName: '焰狱贯星',
    portrait: 'R',
  },
  xiya: {
    id: 'xiya', name: '希娅', weapon: 'staff', elem: 'water',
    lv: 40, exp: 0.71, power: 7960,
    hp: 4380, atk: 590, crit: 14, def: 210,
    weaponName: '潮声法杖·澄露', weaponLv: 38, weaponElem: 'water',
    skills: ['tideBolt', 'mistVeil', 'windWard', 'skyFang'],
    skillPool: ['tideBolt', 'mistVeil', 'windWard', 'skyFang'],
    sigils: ['hp2', 'burst3', 'cdr2', 'link1'],
    sigilPool: ['hp2', 'burst3', 'cdr2', 'link1', 'crit2'],
    burstName: '沧溟潮歌',
    portrait: 'X',
  },
  balduo: {
    id: 'balduo', name: '巴尔多', weapon: 'axe', elem: 'earth',
    lv: 41, exp: 0.38, power: 8310,
    hp: 5640, atk: 670, crit: 10, def: 310,
    weaponName: '磐岩大斧·镇岳', weaponLv: 40, weaponElem: 'earth',
    skills: ['quakeAxe', 'stoneWall', 'blazeSweep', 'flameLance'],
    skillPool: ['quakeAxe', 'stoneWall', 'blazeSweep', 'flameLance'],
    sigils: ['hp3', 'atk2', 'crit2', 'burst1'],
    sigilPool: ['hp3', 'atk2', 'crit2', 'burst1', 'cdr2'],
    burstName: '崩岳断空',
    portrait: 'B',
  },
  lin: {
    id: 'lin', name: '凛', weapon: 'dualblade', elem: 'dark',
    lv: 39, exp: 0.55, power: 7740,
    hp: 4520, atk: 634, crit: 22, def: 198,
    weaponName: '夜羽双刀·蚀月', weaponLv: 37, weaponElem: 'dark',
    skills: ['nightCut', 'skyFang', 'emeraldSpin', 'riftFlash'],
    skillPool: ['nightCut', 'skyFang', 'emeraldSpin', 'riftFlash'],
    sigils: ['crit4', 'atk2', 'cdr2', 'burst1'],
    sigilPool: ['crit4', 'atk2', 'cdr2', 'burst1'],
    burstName: '永夜双葬',
    portrait: 'L',
  },
  viola: {
    id: 'viola', name: '薇奥拉', weapon: 'dualgun', elem: 'light',
    lv: 38, exp: 0.29, power: 7610,
    hp: 4210, atk: 578, crit: 16, def: 188,
    weaponName: '晨辉双枪·白昼', weaponLv: 36, weaponElem: 'light',
    skills: ['lumenShot', 'tideBolt', 'mistVeil', 'windWard'],
    skillPool: ['lumenShot', 'tideBolt', 'mistVeil', 'windWard'],
    sigils: ['burst3', 'link1', 'crit2', 'hp2'],
    sigilPool: ['burst3', 'link1', 'crit2', 'hp2'],
    burstName: '圣辉齐射',
    portrait: 'V',
  },
};

export const DIFFS = [
  { id: 'normal',  name: '普通', en: 'NORMAL' },
  { id: 'hard',    name: '困难', en: 'HARD' },
  { id: 'extreme', name: '极难', en: 'EXTREME' },
  { id: 'legend',  name: '传说', en: 'LEGEND' },
];

export const QUESTS = [
  { id: 'cloudport', diff: 'normal', name: '云港清剿', type: '讨伐', typeId: 'hunt',
    place: '东云港码头', rec: 18000, reward: '铜徽印箱',
    goal: '清剿盘踞云港的翼蜥群，恢复飞空艇航道。',
    rewards: [{ name: '云铁矿', rarity: 'copper' }, { name: '航路补给', rarity: 'copper' }],
    boss: '翼蜥头领', bossElem: 'wind' },
  { id: 'mistbridge', diff: 'normal', name: '雾桥护送', type: '护送', typeId: 'escort',
    place: '雾隐吊桥', rec: 19500, reward: '银币袋',
    goal: '护送商队通过雾桥，抵御沿途伏击。',
    rewards: [{ name: '商队谢礼', rarity: 'silver' }, { name: '雾晶', rarity: 'copper' }],
    boss: '雾隐盗匪', bossElem: 'dark' },
  { id: 'thunder', diff: 'hard', name: '雷鸣矿脉', type: '讨伐', typeId: 'hunt',
    place: '雷脊矿岛', rec: 25000, reward: '银武器箱',
    goal: '击败占据矿脉的雷角兽，夺回开采权。',
    rewards: [{ name: '雷纹钢', rarity: 'silver' }, { name: '矿脉徽印', rarity: 'silver' }],
    boss: '雷角兽', bossElem: 'light' },
  { id: 'frost', diff: 'hard', name: '霜羽巢穴', type: '探索', typeId: 'explore',
    place: '北境霜崖', rec: 26200, reward: '冰羽披风',
    goal: '深入霜羽巢穴，取回失落的航图残页。',
    rewards: [{ name: '航图残页', rarity: 'silver' }, { name: '霜羽', rarity: 'copper' }],
    boss: '霜羽鹫', bossElem: 'water' },
  { id: 'furnace', diff: 'extreme', name: '熔炉之巅的咆哮', type: '首领讨伐', typeId: 'boss',
    place: '火山岛 · 熔岩竞技场', rec: 32000, reward: '金武器箱',
    goal: '讨伐苏醒的天渊兽「焰冠龙 伊格瑞斯」，阻止火山岛崩解。',
    rewards: [
      { name: '焰冠鳞片', rarity: 'gold' },
      { name: '熔核结晶', rarity: 'silver' },
      { name: '空行者徽记', rarity: 'gold' },
      { name: '火山铁矿', rarity: 'copper' },
    ],
    boss: '焰冠龙 伊格瑞斯', bossElem: 'fire', featured: true },
  { id: 'abyss', diff: 'extreme', name: '深渊灯塔', type: '讨伐', typeId: 'hunt',
    place: '沉雾深渊灯塔', rec: 33500, reward: '暗纹徽印',
    goal: '点亮被魔物占据的灯塔，驱散深渊迷雾。',
    rewards: [{ name: '灯塔核心', rarity: 'gold' }, { name: '雾油', rarity: 'silver' }],
    boss: '深渊守灯者', bossElem: 'dark' },
  { id: 'gate', diff: 'legend', name: '天渊之门', type: '首领讨伐', typeId: 'boss',
    place: '群岛尽头 · 天渊门', rec: 42000, reward: '传说武器',
    goal: '叩开天渊之门，直面沉睡最久的巨兽。',
    rewards: [{ name: '天渊碎片', rarity: 'gold' }, { name: '传说徽印', rarity: 'gold' }],
    boss: '门扉巨像', bossElem: 'earth' },
  { id: 'echo', diff: 'legend', name: '云下的回声', type: '探索', typeId: 'explore',
    place: '云海裂隙', rec: 45000, reward: '未知航图',
    goal: '循着云下传来的回声，寻找传说中的大地。',
    rewards: [{ name: '云下残响', rarity: 'gold' }, { name: '未知种子', rarity: 'silver' }],
    boss: '裂隙看守', bossElem: 'light' },
];

export const BOSS = {
  name: '焰冠龙 伊格瑞斯',
  title: '熔炉之冠 · 苏醒的天渊兽',
  lv: 45,
  elem: 'fire',
  weak: 'water',
  layers: 8,
};

export const GLOSSARY = {
  天渊兽: '沉睡在浮空群岛深处的远古巨兽。它们接连苏醒，岛屿的平衡开始崩坏。',
  空行者: '驾驶飞空艇往来群岛、接受委托并讨伐魔物的人。',
  浮空群岛: '漂浮在无边云海上方的成千上万座岛屿，是空行者远航的舞台。',
  飞空艇: '岛与岛之间往来的空中船舰。晨星号即是本队的座舰。',
  云海: '群岛之下翻涌的无边云层。传说云海之下还有一片无人见过的大地。',
  晨星号: '艾琳一行驾驶的飞空艇，船首绘有破晓之星。',
  徽印: '可自由镶嵌的特性结晶。同类特性可以叠加，强化角色能力。',
  奥义: '角色积蓄奥义槽后释放的必杀技。多人接连释放可形成连锁奥义。',
};

export const STORY = [
  { speaker: '艾琳', text: '云层裂开的那一刻，我听见了火山岛深处的咆哮。那不是风声——是天渊兽醒了。' },
  { speaker: '罗克', text: '熔炉之巅的温度还在上升。空行者公会把这单标成了极难，但晨星号没有回头的理由。' },
  { speaker: '希娅', text: '伊格瑞斯是火属性的巨兽，弱点是水。我会把潮汐术准备好，你们只管把连携值推上去。' },
  { speaker: '巴尔多', text: '超载之后它会更凶。记住：压住它，直到破防。破防的那几息，就是我们结束战斗的时候。' },
  { speaker: '艾琳', text: '传说云海之下还有一片没有人见过的大地。若要继续远航，就先让这座岛重新安静下来。' },
];

export const CHAPTER = { no: '第一章', name: '熔炉之巅的咆哮', en: 'CHAPTER I  ·  THE FURNACE ROAR' };

export const RESULT = {
  time: '04:32',
  rank: 'S+',
  mvp: 'ailin',
  contrib: [
    { id: 'ailin', dmg: 428600, heal: 0,     link: 86 },
    { id: 'luoke', dmg: 391200, heal: 0,     link: 74 },
    { id: 'xiya',  dmg: 276400, heal: 18200, link: 69 },
    { id: 'balduo',dmg: 354800, heal: 0,     link: 71 },
  ],
  exp: [
    { id: 'ailin', from: 42, to: 43, gain: 1860 },
    { id: 'luoke', from: 41, to: 42, gain: 1740 },
    { id: 'xiya',  from: 40, to: 41, gain: 1690 },
    { id: 'balduo',from: 41, to: 42, gain: 1710 },
  ],
  chests: [
    { rarity: 'copper', items: [{ name: '火山铁矿', rarity: 'copper' }, { name: '航路补给', rarity: 'copper' }] },
    { rarity: 'silver', items: [{ name: '熔核结晶', rarity: 'silver' }, { name: '潮纹徽印', rarity: 'silver' }] },
    { rarity: 'gold',   items: [{ name: '焰冠鳞片', rarity: 'gold' }, { name: '空行者徽记', rarity: 'gold' }, { name: '翠风细剑图纸', rarity: 'gold' }] },
  ],
};

export const SCREENS = [
  { id: 'title',  name: '标题' },
  { id: 'story',  name: '剧情' },
  { id: 'quest',  name: '任务' },
  { id: 'party',  name: '编队' },
  { id: 'battle', name: '战斗' },
  { id: 'burst',  name: '奥义' },
  { id: 'result', name: '结算' },
];

export function partyPower(slots) {
  return slots.reduce((s, id) => s + (CHARACTERS[id]?.power || 0), 0);
}

export function traitSummary(sigilIds) {
  const map = {};
  for (const id of sigilIds) {
    const s = SIGILS[id];
    if (!s) continue;
    if (!map[s.trait]) map[s.trait] = { trait: s.trait, lv: 0, stat: s.stat, val: 0 };
    map[s.trait].lv += s.lv;
    map[s.trait].val += s.val;
  }
  return Object.values(map);
}

const SKILL_BONUS = {
  galeSlash:   { atk: 18, crit: 1 },
  skyFang:     { atk: 14, crit: 2 },
  emeraldSpin: { atk: 10, def: 8 },
  windWard:    { hp: 220, def: 18 },
  riftFlash:   { atk: 36, crit: 4 },
  flameLance:  { atk: 22 },
  blazeSweep:  { atk: 16, crit: 1 },
  tideBolt:    { atk: 12 },
  mistVeil:    { hp: 180 },
  quakeAxe:    { atk: 20, def: 6 },
  stoneWall:   { hp: 160, def: 22 },
  nightCut:    { atk: 24, crit: 3 },
  lumenShot:   { atk: 15, crit: 2 },
};

export function computeStats(ch) {
  const base = { hp: ch.hp, atk: ch.atk, crit: ch.crit, def: ch.def, cdr: 0, burst: 0, link: 0 };
  for (const id of ch.skills) {
    const b = SKILL_BONUS[id];
    if (!b) continue;
    base.hp += b.hp || 0;
    base.atk += b.atk || 0;
    base.crit += b.crit || 0;
    base.def += b.def || 0;
  }
  for (const id of ch.sigils) {
    const s = SIGILS[id];
    if (!s) continue;
    if (s.stat === 'hp') base.hp += s.val;
    if (s.stat === 'atk') base.atk += s.val;
    if (s.stat === 'crit') base.crit += s.val;
    if (s.stat === 'cdr') base.cdr += s.val;
    if (s.stat === 'burst') base.burst += s.val;
    if (s.stat === 'link') base.link += s.val;
  }
  return base;
}
