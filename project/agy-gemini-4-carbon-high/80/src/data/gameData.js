// Canonical Game Data for 《浮空群岛传说》(Legend of the Floating Isles)
// Strictly adheres to Section 2.3 character/weapon/element roster and boss specifications.

export const LORE_CODEX = {
  浮空群岛: {
    term: '浮空群岛',
    subtitle: 'THE FLOATING ARCHIPELAGO',
    category: '世界地理',
    desc: '漂浮于万丈高空之上的无尽岛链。依托岛核中的太古风晶维持浮力，岛屿之下便是翻涌不息的无边云海。',
  },
  晨星号: {
    term: '晨星号',
    subtitle: 'AIRSHIP MORNING STAR',
    category: '远航飞空艇',
    desc: '艾琳一行人驾驶的高机动双桅飞空艇。配备星盘罗经与耐热龙骨，能够穿越风暴与火山热流直抵天渊核心。',
  },
  空行者: {
    term: '空行者',
    subtitle: 'SKYFARERS',
    category: '职业与旅团',
    desc: '驾驭飞空艇穿梭于群岛之间、在柜台承接高危委托并讨伐魔物的冒险者。唯有精英空行者敢于直面苏醒的天渊兽。',
  },
  天渊兽: {
    term: '天渊兽',
    subtitle: 'ABYSSAL SKY-BEASTS',
    category: '太古巨兽',
    desc: '沉睡于群岛深渊的远古灾厄巨兽。近期接连苏醒，其狂暴的以太脉动正在令整片浮空群岛的浮力平衡走向崩坏。',
  },
  云海之下: {
    term: '云海之下',
    subtitle: 'BENEATH THE SEA OF CLOUDS',
    category: '远古传说',
    desc: '空行者世代口耳相传的终极秘境——据说穿过狂暴的雷暴云海最底层，仍存在着一片无人踏足过的辽阔大地。',
  },
};

export const STORY_SCRIPT = [
  {
    id: 'line-1',
    speaker: '艾琳',
    role: '「晨星号」领航剑士',
    element: 'wind',
    weapon: '单手剑',
    location: '飞空艇「晨星号」· 前甲板瞭望台',
    // Segments wrapped in [[term]] become interactive Lore Codex triggers
    text: '前方云层开始泛红了……看来火山岛的热流比航海图上记载的还要猛烈。身为[[空行者]]，终于要正面迎战苏醒的[[天渊兽]]了。',
  },
  {
    id: 'line-2',
    speaker: '希娅',
    role: '星咏水术师',
    element: 'water',
    weapon: '法杖',
    location: '飞空艇「晨星号」· 星盘观测席',
    text: '星盘读数正在剧烈震荡。盘踞在熔炉之巅的「焰冠龙 伊格瑞斯」属极强火系以太，我的水属性术式能压制它的炎铠。',
  },
  {
    id: 'line-3',
    speaker: '罗克',
    role: '赤焰突击枪兵',
    element: 'fire',
    weapon: '长枪',
    location: '飞空艇「晨星号」· 武装整备廊',
    text: '哈，管它是什么太古巨兽！只要[[晨星号]]能切进火山口上空，我和巴尔多在正面顶住它的超载猛攻，绝不让它踏碎这座岛！',
  },
  {
    id: 'line-4',
    speaker: '艾琳',
    role: '「晨星号」领航剑士',
    element: 'wind',
    weapon: '单手剑',
    location: '飞空艇「晨星号」· 舰桥舵轮',
    text: '好！先到任务柜台确认最终讨伐委托与编队徽印。为了守护[[浮空群岛]]，也为了揭开[[云海之下]]的真相——全员准备整备出航！',
  },
];

export const CHAPTER_CARD = {
  number: 'CHAPTER III · 第三章',
  title: '熔炉之巅的咆哮',
  en: 'ROAR ATOP THE SMELTING PEAK',
  region: '赤炎火山群岛 · 熔岩竞技场空域',
};

export const TRAIT_DEFINITIONS = {
  攻击强化: {
    name: '攻击强化',
    category: 'atk',
    unitDesc: (lv) => `攻击力 +${lv * 55}，技能伤害 +${lv * 2}%`,
    calc: (lv) => ({ atk: lv * 55, hp: 0, crit: 0, critDmg: 0, cdr: 0, ougiGain: 0, power: lv * 42 }),
  },
  暴击率: {
    name: '暴击率',
    category: 'crit',
    unitDesc: (lv) => `暴击率 +${(lv * 3.0).toFixed(1)}%，暴击伤害 +${lv * 4}%`,
    calc: (lv) => ({ atk: lv * 16, hp: 0, crit: lv * 3.0, critDmg: lv * 4, cdr: 0, ougiGain: 0, power: lv * 48 }),
  },
  生命强化: {
    name: '生命强化',
    category: 'hp',
    unitDesc: (lv) => `最大生命 +${lv * 160}，受创减免 +${(lv * 1.5).toFixed(1)}%`,
    calc: (lv) => ({ atk: 0, hp: lv * 160, crit: 0, critDmg: 0, cdr: 0, ougiGain: 0, power: lv * 32 }),
  },
  急速冷却: {
    name: '急速冷却',
    category: 'cdr',
    unitDesc: (lv) => `技能急速 +${(lv * 2.5).toFixed(1)}%，连携获取 +${lv * 3}%`,
    calc: (lv) => ({ atk: lv * 12, hp: 0, crit: 0, critDmg: 0, cdr: lv * 2.5, ougiGain: 0, power: lv * 40 }),
  },
  怒涛奥义: {
    name: '怒涛奥义',
    category: 'ougi',
    unitDesc: (lv) => `奥义充能效率 +${lv * 5}%，连锁奥义上限 +${lv * 3}%`,
    calc: (lv) => ({ atk: lv * 22, hp: 0, crit: 0, critDmg: lv * 2, cdr: 0, ougiGain: lv * 5, power: lv * 45 }),
  },
  属性专精: {
    name: '属性专精',
    category: 'atk',
    unitDesc: (lv) => `属性攻击倍率 +${(lv * 3.5).toFixed(1)}%，破防效率 +${lv * 4}%`,
    calc: (lv) => ({ atk: lv * 38, hp: lv * 40, crit: lv * 1.0, critDmg: 0, cdr: 0, ougiGain: lv * 2, power: lv * 46 }),
  },
};

export const SIGIL_POOL = [
  { id: 'sig-crit-4a', name: '苍风鹰眼徽印 IV', trait: '暴击率', level: 4, rarity: 'gold' },
  { id: 'sig-atk-5', name: '晨星战意徽印 V', trait: '攻击强化', level: 5, rarity: 'gold' },
  { id: 'sig-hp-3', name: '磐岩守护徽印 III', trait: '生命强化', level: 3, rarity: 'silver' },
  { id: 'sig-ougi-4', name: '天渊共鸣徽印 IV', trait: '怒涛奥义', level: 4, rarity: 'gold' },
  { id: 'sig-cdr-3', name: '流风迅捷徽印 III', trait: '急速冷却', level: 3, rarity: 'silver' },
  { id: 'sig-crit-4b', name: '赤金狂袭徽印 IV', trait: '暴击率', level: 4, rarity: 'gold' },
  { id: 'sig-elem-5', name: '万象天风徽印 V', trait: '属性专精', level: 5, rarity: 'gold' },
  { id: 'sig-atk-3', name: '锐锋铁誓徽印 III', trait: '攻击强化', level: 3, rarity: 'silver' },
  { id: 'sig-hp-4', name: '云海巨壁徽印 IV', trait: '生命强化', level: 4, rarity: 'gold' },
  { id: 'sig-cdr-2', name: '轻羽回响徽印 II', trait: '急速冷却', level: 2, rarity: 'bronze' },
  { id: 'sig-ougi-2', name: '星火脉动徽印 II', trait: '怒涛奥义', level: 2, rarity: 'bronze' },
  { id: 'sig-crit-2', name: '猎风直觉徽印 II', trait: '暴击率', level: 2, rarity: 'bronze' },
];

export const SKILL_LIBRARY = {
  艾琳: [
    {
      id: 'sk-eileen-1',
      name: '裂风瞬影斩',
      cd: 6.0,
      icon: 'slash',
      desc: '化作疾风突进三连斩，造成高额风属性伤害并积蓄连携值。',
      mods: { atk: 120, hp: 0, crit: 2.5, cdr: 1.5, power: 115 },
    },
    {
      id: 'sk-eileen-2',
      name: '回旋岚刃舞',
      cd: 9.0,
      icon: 'vortex',
      desc: '掀起螺旋风刃持续切割目标，对超载状态首领造成双倍削韧。',
      mods: { atk: 155, hp: 60, crit: 1.5, cdr: 0, power: 130 },
    },
    {
      id: 'sk-eileen-3',
      name: '风障护身阵',
      cd: 14.0,
      icon: 'shield',
      desc: '展开环绕气旋减免受创并提升生命上限，偏重稳健防守。',
      mods: { atk: 20, hp: 420, crit: 0, cdr: 2.0, power: 95 },
    },
    {
      id: 'sk-eileen-4',
      name: '天翔燕返',
      cd: 11.0,
      icon: 'wings',
      desc: '腾空规避攻击后俯冲劈斩，命中时大幅充能自身奥义槽。',
      mods: { atk: 140, hp: 80, crit: 3.0, cdr: 1.0, power: 135 },
    },
    {
      id: 'sk-eileen-5',
      name: '疾风迅雷刺',
      cd: 7.5,
      icon: 'thrust',
      desc: '舍弃防御倾力贯刺弱点，大幅提升攻击与暴击率的高阶剑技。',
      mods: { atk: 225, hp: 60, crit: 5.5, cdr: 3.0, power: 195 },
    },
    {
      id: 'sk-eileen-6',
      name: '星风共鸣曲',
      cd: 15.0,
      icon: 'star',
      desc: '激励全队风行步伐，缩短冷却并提升奥义获取效率。',
      mods: { atk: 95, hp: 180, crit: 2.0, cdr: 5.5, power: 150 },
    },
  ],
  罗克: [
    {
      id: 'sk-roke-1',
      name: '红莲突进枪',
      cd: 6.5,
      icon: 'thrust',
      desc: '裹挟烈焰直线冲锋刺击，强力压制巨兽正面架势。',
      mods: { atk: 145, hp: 100, crit: 2.0, cdr: 0, power: 120 },
    },
    {
      id: 'sk-roke-2',
      name: '炎龙破甲击',
      cd: 10.0,
      icon: 'meteor',
      desc: '重枪砸落引发熔火爆破，削减目标防御15%。',
      mods: { atk: 165, hp: 80, crit: 3.0, cdr: 0, power: 135 },
    },
    {
      id: 'sk-roke-3',
      name: '不屈赤壁',
      cd: 14.0,
      icon: 'shield',
      desc: '横枪格挡并吸引首领仇恨，大幅提高生命韧性。',
      mods: { atk: 50, hp: 380, crit: 0, cdr: 1.5, power: 110 },
    },
    {
      id: 'sk-roke-4',
      name: '燎原连环刺',
      cd: 8.5,
      icon: 'slash',
      desc: '高速七连火枪乱舞，迅速抬升全队连携槽。',
      mods: { atk: 150, hp: 60, crit: 3.5, cdr: 2.0, power: 130 },
    },
    {
      id: 'sk-roke-5',
      name: '天火坠星枪',
      cd: 12.0,
      icon: 'star',
      desc: '高跃投掷爆炎长枪，极高攻击加成但牺牲部分防护。',
      mods: { atk: 230, hp: -40, crit: 4.5, cdr: 1.0, power: 170 },
    },
  ],
  希娅: [
    {
      id: 'sk-thea-1',
      name: '沧澜冰枪阵',
      cd: 6.0,
      icon: 'thrust',
      desc: '召唤多枚高压水澜冰枪齐射，对火属性敌人造成高倍弱点打击。',
      mods: { atk: 150, hp: 40, crit: 3.0, cdr: 2.0, power: 130 },
    },
    {
      id: 'sk-thea-2',
      name: '星海祈愿露',
      cd: 13.0,
      icon: 'wave',
      desc: '降下甘霖恢复全队生命并驱散灼烧异常。',
      mods: { atk: 60, hp: 340, crit: 0, cdr: 3.5, power: 125 },
    },
    {
      id: 'sk-thea-3',
      name: '漩涡缚龙环',
      cd: 10.5,
      icon: 'vortex',
      desc: '在首领足下生成激流漩涡，持续削减超载模式槽。',
      mods: { atk: 135, hp: 90, crit: 2.5, cdr: 2.5, power: 130 },
    },
    {
      id: 'sk-thea-4',
      name: '零度潮汐炮',
      cd: 12.0,
      icon: 'star',
      desc: '汇聚苍蓝星辉发射贯穿水柱，高暴击弱点爆发术式。',
      mods: { atk: 185, hp: 30, crit: 4.5, cdr: 1.0, power: 150 },
    },
    {
      id: 'sk-thea-5',
      name: '深海镜面盾',
      cd: 15.0,
      icon: 'shield',
      desc: '为全队赋予水镜护盾，反射部分火焰冲击。',
      mods: { atk: 45, hp: 410, crit: 0, cdr: 3.0, power: 118 },
    },
  ],
  巴尔多: [
    {
      id: 'sk-baldo-1',
      name: '裂地重劈',
      cd: 7.5,
      icon: 'slash',
      desc: '挥舞巨斧震裂岩层，具有极高破防削韧倍率。',
      mods: { atk: 160, hp: 160, crit: 1.5, cdr: 0, power: 128 },
    },
    {
      id: 'sk-baldo-2',
      name: '山岳咆哮',
      cd: 14.0,
      icon: 'shield',
      desc: '战吼鼓舞全队攻防，并赋予自身霸体刚毅状态。',
      mods: { atk: 80, hp: 460, crit: 0, cdr: 1.5, power: 130 },
    },
    {
      id: 'sk-baldo-3',
      name: '岩崩回旋斩',
      cd: 9.5,
      icon: 'vortex',
      desc: '蓄力大回旋挥砍，卷起碎岩风暴连续重创目标。',
      mods: { atk: 175, hp: 120, crit: 2.5, cdr: 0, power: 136 },
    },
    {
      id: 'sk-baldo-4',
      name: '断界陨石落',
      cd: 12.5,
      icon: 'meteor',
      desc: '跃起全力劈落，对超载或破防巨兽造成毁灭性重击。',
      mods: { atk: 205, hp: 100, crit: 3.5, cdr: 0, power: 152 },
    },
    {
      id: 'sk-baldo-5',
      name: '狂战碎骨击',
      cd: 8.0,
      icon: 'thrust',
      desc: '压低护甲换取极限重斧破坏力。',
      mods: { atk: 245, hp: -120, crit: 4.0, cdr: 1.0, power: 162 },
    },
  ],
  凛: [
    {
      id: 'sk-rin-1',
      name: '夜影乱舞刃',
      cd: 5.5,
      icon: 'slash',
      desc: '暗影瞬步贴身十二连斩，极速积攒连携与奥义。',
      mods: { atk: 175, hp: 20, crit: 5.0, cdr: 2.5, power: 155 },
    },
    {
      id: 'sk-rin-2',
      name: '蚀月穿心刺',
      cd: 8.5,
      icon: 'thrust',
      desc: '绕背发动致命暗影突刺，背击必定暴击。',
      mods: { atk: 195, hp: 0, crit: 6.0, cdr: 1.5, power: 165 },
    },
    {
      id: 'sk-rin-3',
      name: '残影霞雾',
      cd: 12.0,
      icon: 'wings',
      desc: '留下暗影分身诱敌并提升闪避与技能急速。',
      mods: { atk: 110, hp: 140, crit: 3.0, cdr: 4.5, power: 138 },
    },
    {
      id: 'sk-rin-4',
      name: '冥渊回旋轮',
      cd: 10.0,
      icon: 'vortex',
      desc: '双刀交错掷出暗月刃轮，持续撕裂目标弱点。',
      mods: { atk: 180, hp: 40, crit: 4.0, cdr: 2.0, power: 148 },
    },
  ],
  薇奥拉: [
    {
      id: 'sk-viola-1',
      name: '圣光弹幕雨',
      cd: 6.0,
      icon: 'star',
      desc: '双枪倾泻光辉以太弹幕，中距离安全压制巨兽。',
      mods: { atk: 165, hp: 60, crit: 4.5, cdr: 2.5, power: 152 },
    },
    {
      id: 'sk-viola-2',
      name: '破晓狙击弹',
      cd: 9.5,
      icon: 'thrust',
      desc: '精确锁定首领核心发射贯穿光束，高暴击伤害。',
      mods: { atk: 200, hp: 20, crit: 5.5, cdr: 1.0, power: 166 },
    },
    {
      id: 'sk-viola-3',
      name: '辉耀滑步',
      cd: 11.0,
      icon: 'wings',
      desc: '灵巧滑步射击并为全队赋予光辉暴击增益。',
      mods: { atk: 130, hp: 120, crit: 4.0, cdr: 3.5, power: 145 },
    },
    {
      id: 'sk-viola-4',
      name: '天光圣裁阵',
      cd: 13.5,
      icon: 'meteor',
      desc: '在目标区域降下光柱轰炸，大幅加快连携累积。',
      mods: { atk: 185, hp: 80, crit: 3.5, cdr: 2.0, power: 154 },
    },
  ],
};

export const INITIAL_CHARACTERS = [
  {
    id: 'eileen',
    name: '艾琳',
    en: 'EILEEN',
    title: '苍风领航剑士',
    weaponType: '单手剑',
    element: 'wind',
    level: 60,
    exp: 18450,
    expMax: 22000,
    baseStats: { hp: 6180, atk: 1680, crit: 24.0, critDmg: 165, cdr: 8.0, ougiGain: 105, basePower: 5210 },
    weapon: {
      name: '苍穹风语剑 +15',
      level: 60,
      element: 'wind',
      rarity: 'gold',
      atk: 490,
      trait: '风刃追击 Lv.5',
    },
    equippedSkills: ['sk-eileen-1', 'sk-eileen-2', 'sk-eileen-3', 'sk-eileen-4'],
    equippedSigils: ['sig-crit-4a', 'sig-atk-5', 'sig-hp-3', 'sig-ougi-4', 'sig-cdr-3'],
    ougi: {
      name: '苍穹裂风·千羽斩',
      en: 'AZURE TEMPEST: THOUSAND PLUMES',
      damage: 52400,
    },
  },
  {
    id: 'roke',
    name: '罗克',
    en: 'ROKE',
    title: '赤焰突击枪兵',
    weaponType: '长枪',
    element: 'fire',
    level: 58,
    exp: 15900,
    expMax: 20000,
    baseStats: { hp: 6840, atk: 1590, crit: 19.5, critDmg: 155, cdr: 5.0, ougiGain: 100, basePower: 4990 },
    weapon: {
      name: '红莲龙脊枪 +12',
      level: 58,
      element: 'fire',
      rarity: 'gold',
      atk: 465,
      trait: '烈焰破甲 Lv.4',
    },
    equippedSkills: ['sk-roke-1', 'sk-roke-2', 'sk-roke-3', 'sk-roke-4'],
    equippedSigils: ['sig-atk-5', 'sig-hp-4', 'sig-ougi-2', 'sig-crit-2', 'sig-atk-3'],
    ougi: {
      name: '红莲破城·炎龙贯',
      en: 'CRIMSON WYRM: FORTRESS BREAKER',
      damage: 56800,
    },
  },
  {
    id: 'thea',
    name: '希娅',
    en: 'THEA',
    title: '沧溟星咏术师',
    weaponType: '法杖',
    element: 'water',
    level: 59,
    exp: 17100,
    expMax: 21000,
    baseStats: { hp: 5620, atk: 1740, crit: 22.0, critDmg: 160, cdr: 12.0, ougiGain: 110, basePower: 5060 },
    weapon: {
      name: '星海潮汐杖 +14',
      level: 59,
      element: 'water',
      rarity: 'gold',
      atk: 480,
      trait: '弱点潮涌 Lv.5',
    },
    equippedSkills: ['sk-thea-1', 'sk-thea-2', 'sk-thea-3', 'sk-thea-4'],
    equippedSigils: ['sig-elem-5', 'sig-cdr-3', 'sig-ougi-4', 'sig-atk-3', 'sig-hp-3'],
    ougi: {
      name: '沧溟星咏·零度潮汐',
      en: 'ASTRAL ABYSS: ABSOLUTE TIDE',
      damage: 68900,
      isWeakness: true,
    },
  },
  {
    id: 'baldo',
    name: '巴尔多',
    en: 'BALDO',
    title: '崩岳重装战斧',
    weaponType: '大斧',
    element: 'earth',
    level: 58,
    exp: 13800,
    expMax: 20000,
    baseStats: { hp: 7650, atk: 1620, crit: 16.0, critDmg: 160, cdr: 4.0, ougiGain: 98, basePower: 4890 },
    weapon: {
      name: '泰坦断岳斧 +12',
      level: 58,
      element: 'earth',
      rarity: 'silver',
      atk: 455,
      trait: '刚毅震击 Lv.4',
    },
    equippedSkills: ['sk-baldo-1', 'sk-baldo-2', 'sk-baldo-3', 'sk-baldo-4'],
    equippedSigils: ['sig-hp-4', 'sig-atk-5', 'sig-hp-3', 'sig-ougi-2', 'sig-cdr-2'],
    ougi: {
      name: '崩岳断界·大地轰鸣',
      en: 'EARTHSHATTER: CONTINENTAL ROAR',
      damage: 61200,
    },
  },
  {
    id: 'rin',
    name: '凛',
    en: 'RIN',
    title: '夜影疾风双刃',
    weaponType: '双刀',
    element: 'dark',
    level: 59,
    exp: 16400,
    expMax: 21000,
    baseStats: { hp: 5420, atk: 1810, crit: 28.5, critDmg: 175, cdr: 10.0, ougiGain: 108, basePower: 5140 },
    weapon: {
      name: '胧月夜影双刃 +14',
      level: 59,
      element: 'dark',
      rarity: 'gold',
      atk: 485,
      trait: '暗影连击 Lv.5',
    },
    equippedSkills: ['sk-rin-1', 'sk-rin-2', 'sk-rin-3', 'sk-rin-4'],
    equippedSigils: ['sig-crit-4a', 'sig-crit-4b', 'sig-atk-3', 'sig-cdr-3', 'sig-ougi-2'],
    ougi: {
      name: '冥月无双·千影葬',
      en: 'ECLIPSE PHANTOM: SHADOW BURIAL',
      damage: 59400,
    },
  },
  {
    id: 'viola',
    name: '薇奥拉',
    en: 'VIOLA',
    title: '破晓辉光双铳',
    weaponType: '双枪',
    element: 'light',
    level: 60,
    exp: 19200,
    expMax: 22000,
    baseStats: { hp: 5580, atk: 1775, crit: 26.0, critDmg: 170, cdr: 9.5, ougiGain: 106, basePower: 5110 },
    weapon: {
      name: '圣裁晨星双铳 +14',
      level: 60,
      element: 'light',
      rarity: 'gold',
      atk: 478,
      trait: '光辉贯穿 Lv.5',
    },
    equippedSkills: ['sk-viola-1', 'sk-viola-2', 'sk-viola-3', 'sk-viola-4'],
    equippedSigils: ['sig-crit-4a', 'sig-atk-5', 'sig-cdr-3', 'sig-ougi-4', 'sig-crit-2'],
    ougi: {
      name: '破晓圣裁·天光星雨',
      en: 'DAWNBREAKER: CELESTIAL BARRAGE',
      damage: 60200,
    },
  },
];

export const CHAIN_FINISHERS = {
  wind: {
    element: 'wind',
    label: '风属性终结技',
    name: '万象天风·创世岚星破',
    en: 'TEMPEST GENESIS · ASTRA VORTEX',
    damage: 147200,
  },
  fire: {
    element: 'fire',
    label: '火属性终结技',
    name: '红莲劫火·焚天日冕爆',
    en: 'SOLAR INFERNO · CORONA BURST',
    damage: 144500,
  },
  water: {
    element: 'water',
    label: '水属性终结技',
    name: '沧溟神威·星海零度界',
    en: 'OCEANIC ZERO · ABYSSAL NOVA',
    damage: 158000,
  },
  earth: {
    element: 'earth',
    label: '土属性终结技',
    name: '太古磐星·万岳崩天锤',
    en: 'TERRA MONOLITH · GENESIS CRASH',
    damage: 143800,
  },
  dark: {
    element: 'dark',
    label: '暗属性终结技',
    name: '永夜星蚀·虚空终焉斩',
    en: 'VOID ECLIPSE · OBLIVION SLASH',
    damage: 149000,
  },
  light: {
    element: 'light',
    label: '光属性终结技',
    name: '圣耀天穹·晨星创世纪',
    en: 'MORNING STAR · RADIANT JUDGEMENT',
    damage: 150400,
  },
};

export const QUEST_TIERS = [
  { id: 'normal', name: '普通', en: 'NORMAL', rankCode: 'RANK I' },
  { id: 'hard', name: '困难', en: 'HARD', rankCode: 'RANK II' },
  { id: 'extreme', name: '极难', en: 'EXTREME', rankCode: 'RANK III' },
  { id: 'legend', name: '传说', en: 'LEGEND', rankCode: 'RANK IV' },
];

export const QUESTS = [
  // 普通
  {
    id: 'q-norm-1',
    tier: 'normal',
    name: '火山外环的热流观测',
    type: '遗迹调查',
    location: '火山岛 · 外环风晶台地',
    recPower: 14500,
    mainReward: { name: '熔岩铁砂 ×5', rarity: 'bronze', cat: 'hp' },
    boss: { name: '焰冠龙 伊格瑞斯（远距观测）', element: 'fire', weakness: 'water' },
    objective: '抵达火山岛外环观测塔，记录天渊兽「焰冠龙 伊格瑞斯」苏醒引发的地脉热流异常并安全返航。',
    rewards: [
      { name: '熔岩铁砂 ×5', rarity: 'bronze', desc: '锻造基础防具的耐热矿砂' },
      { name: '风精微晶 ×3', rarity: 'bronze', desc: '浮空岛常见的以太结晶' },
      { name: '轻羽回响徽印 II', rarity: 'bronze', desc: '提供急速冷却 Lv.2' },
    ],
  },
  {
    id: 'q-norm-2',
    tier: 'normal',
    name: '灰烬云海的补给护航',
    type: '航路护卫',
    location: '赤炎航路 · 第三浮标空域',
    recPower: 16200,
    mainReward: { name: '星火脉动徽印 II', rarity: 'bronze', cat: 'ougi' },
    boss: { name: '焰冠龙 伊格瑞斯（掠空威慑）', element: 'fire', weakness: 'water' },
    objective: '护卫船团穿越火山灰云层，驱离受「焰冠龙 伊格瑞斯」气息刺激而躁动的火羽翼群。',
    rewards: [
      { name: '星火脉动徽印 II', rarity: 'bronze', desc: '提供怒涛奥义 Lv.2' },
      { name: '猎风直觉徽印 II', rarity: 'bronze', desc: '提供暴击率 Lv.2' },
      { name: '远航修缮木材 ×4', rarity: 'bronze', desc: '飞空艇甲板维护资材' },
    ],
  },
  // 困难
  {
    id: 'q-hard-1',
    tier: 'hard',
    name: '灼热航路防卫作战',
    type: '航路护卫',
    location: '火山岛 · 赤岩停泊港',
    recPower: 20500,
    mainReward: { name: '赤龙坚鳞 ×2', rarity: 'silver', cat: 'atk' },
    boss: { name: '焰冠龙 伊格瑞斯（前哨遭遇）', element: 'fire', weakness: 'water' },
    objective: '「焰冠龙 伊格瑞斯」逼近赤岩停泊港！在飞空艇撤离完成前击退它的先遣强袭。',
    rewards: [
      { name: '赤龙坚鳞 ×2', rarity: 'silver', desc: '蕴含高热以太的坚硬龙鳞' },
      { name: '锐锋铁誓徽印 III', rarity: 'silver', desc: '提供攻击强化 Lv.3' },
      { name: '熔岩铁砂 ×8', rarity: 'bronze', desc: '锻造防具的耐热矿砂' },
    ],
  },
  {
    id: 'q-hard-2',
    tier: 'hard',
    name: '古代星盘祭坛夺还',
    type: '遗迹调查',
    location: '火山岛 · 沉没星盘回廊',
    recPower: 22000,
    mainReward: { name: '流风迅捷徽印 III', rarity: 'silver', cat: 'cdr' },
    boss: { name: '焰冠龙 伊格瑞斯（火脉投影）', element: 'fire', weakness: 'water' },
    objective: '深入火山腹地的太古星盘回廊，击碎「焰冠龙 伊格瑞斯」留下的狂暴火脉核心。',
    rewards: [
      { name: '流风迅捷徽印 III', rarity: 'silver', desc: '提供急速冷却 Lv.3' },
      { name: '磐岩守护徽印 III', rarity: 'silver', desc: '提供生命强化 Lv.3' },
      { name: '星尘以太瓶 ×4', rarity: 'bronze', desc: '提炼高阶徽印的触媒' },
    ],
  },
  // 极难 (Flagship Demo Quest!)
  {
    id: 'q-ext-roar',
    tier: 'extreme',
    name: '熔炉之巅的咆哮',
    type: '首领讨伐',
    location: '火山岛 · 熔岩竞技场',
    recPower: 24500,
    mainReward: { name: '焰冠龙逆鳞', rarity: 'gold', cat: 'crit' },
    boss: {
      name: '天渊兽「焰冠龙 伊格瑞斯」',
      shortName: '焰冠龙 伊格瑞斯',
      title: '苏醒的天渊兽 · 熔炉霸主',
      level: 65,
      element: 'fire',
      weakness: 'water',
    },
    objective: '登上火山岛最高处的熔岩竞技场，彻底讨伐完全苏醒的天渊兽「焰冠龙 伊格瑞斯」，阻止群岛浮力崩坏！善用水属性弱点压制其超载狂暴，并以四人连锁奥义一举破防！',
    rewards: [
      { name: '焰冠龙逆鳞 ×1', rarity: 'gold', desc: '天渊兽核心至宝，可锻造传说级武器' },
      { name: '苍风鹰眼徽印 IV', rarity: 'gold', desc: '传说徽印：提供暴击率 Lv.4' },
      { name: '晨星苍穹剑图谱', rarity: 'gold', desc: '单手剑高阶突破星盘图谱' },
      { name: '赤龙坚鳞 ×2', rarity: 'silver', desc: '蕴含高热以太的坚硬龙鳞' },
      { name: '锐锋铁誓徽印 III', rarity: 'silver', desc: '精良徽印：提供攻击强化 Lv.3' },
      { name: '熔岩铁砂 ×5', rarity: 'bronze', desc: '耐热锻造矿砂' },
    ],
  },
  {
    id: 'q-ext-2',
    tier: 'extreme',
    name: '赤炎风暴中的双翼突围',
    type: '首领讨伐',
    location: '火山岛 · 喷发火口上空',
    recPower: 25600,
    mainReward: { name: '天渊共鸣徽印 IV', rarity: 'gold', cat: 'ougi' },
    boss: { name: '天渊兽「焰冠龙 伊格瑞斯」', element: 'fire', weakness: 'water' },
    objective: '在持续喷发的火口热浪中与「焰冠龙 伊格瑞斯」展开限时决战，考验小队的连携时刻爆发力。',
    rewards: [
      { name: '天渊共鸣徽印 IV', rarity: 'gold', desc: '传说徽印：提供怒涛奥义 Lv.4' },
      { name: '赤龙坚鳞 ×3', rarity: 'silver', desc: '蕴含高热以太的坚硬龙鳞' },
      { name: '风精微晶 ×6', rarity: 'bronze', desc: '以太结晶素材' },
    ],
  },
  // 传说
  {
    id: 'q-leg-1',
    tier: 'legend',
    name: '零度云海与焚天赤帝',
    type: '首领讨伐',
    location: '火山岛 · 天渊裂隙最深处',
    recPower: 31500,
    mainReward: { name: '万象天风徽印 V', rarity: 'gold', cat: 'atk' },
    boss: { name: '天渊兽「焰冠龙 伊格瑞斯」（觉醒极境）', element: 'fire', weakness: 'water' },
    objective: '直面解放全部太古神威的「焰冠龙 伊格瑞斯」。超载频率大幅上升，唯有将武器、技能与全身徽印锤炼至极限的空行者小队方可挑战！',
    rewards: [
      { name: '万象天风徽印 V', rarity: 'gold', desc: '至高徽印：提供属性专精 Lv.5' },
      { name: '焰冠龙逆鳞 ×2', rarity: 'gold', desc: '天渊兽核心至宝' },
      { name: '晨星战意徽印 V', rarity: 'gold', desc: '至高徽印：提供攻击强化 Lv.5' },
    ],
  },
];

export const RESULT_DATA = {
  questName: '熔炉之巅的咆哮',
  difficulty: '极难 · EXTREME',
  clearTime: '03:42.85',
  ranks: ['C', 'B', 'A', 'S', 'S+'],
  finalRank: 'S+',
  subScores: [
    { label: '讨伐用时', val: '03:42.85', grade: 'S+' },
    { label: '全员连锁终结', val: '386,500 伤害', grade: 'S+' },
    { label: '连携时刻压制', val: '完美达成', grade: 'S+' },
    { label: '小队受创控制', val: '零员倒地', grade: 'S' },
  ],
  expGain: 12500,
  chests: [
    {
      id: 'chest-bronze',
      rarity: 'bronze',
      title: '铜之战利宝箱',
      drops: [
        { name: '熔岩铁砂 ×5', rarity: 'bronze', cat: 'hp', type: '锻造素材' },
        { name: '风精微晶 ×3', rarity: 'bronze', cat: 'cdr', type: '以太结晶' },
      ],
    },
    {
      id: 'chest-silver',
      rarity: 'silver',
      title: '银之讨伐宝箱',
      drops: [
        { name: '赤龙坚鳞 ×2', rarity: 'silver', cat: 'atk', type: '高阶龙材' },
        { name: '锐锋铁誓徽印 III', rarity: 'silver', cat: 'atk', type: '攻击强化 Lv.3' },
      ],
    },
    {
      id: 'chest-gold',
      rarity: 'gold',
      title: '金之天渊秘宝箱',
      drops: [
        { name: '焰冠龙逆鳞 ×1', rarity: 'gold', cat: 'ougi', type: '天渊至宝' },
        { name: '苍风鹰眼徽印 IV', rarity: 'gold', cat: 'crit', type: '暴击率 Lv.4' },
        { name: '晨星苍穹剑图谱', rarity: 'gold', cat: 'atk', type: '传说武器图谱' },
      ],
    },
  ],
};

// Helper: Calculate derived character stats and stacked trait summary
export function computeCharacterStats(char, overrideSkillMap = null, overrideSigilMap = null) {
  const skillPool = SKILL_LIBRARY[char.name] || [];
  const skillIds = overrideSkillMap ? overrideSkillMap : char.equippedSkills;
  const sigilIds = overrideSigilMap ? overrideSigilMap : char.equippedSigils;

  let hp = char.baseStats.hp;
  let atk = char.baseStats.atk + (char.weapon ? char.weapon.atk : 0);
  let crit = char.baseStats.crit;
  let critDmg = char.baseStats.critDmg;
  let cdr = char.baseStats.cdr;
  let ougiGain = char.baseStats.ougiGain;
  let power = char.baseStats.basePower + (char.weapon ? char.weapon.atk : 0);

  // Sum skill modifiers
  const activeSkills = skillIds.map((sid) => skillPool.find((s) => s.id === sid)).filter(Boolean);
  for (const sk of activeSkills) {
    if (sk.mods) {
      atk += sk.mods.atk || 0;
      hp += sk.mods.hp || 0;
      crit += sk.mods.crit || 0;
      cdr += sk.mods.cdr || 0;
      power += sk.mods.power || 0;
    }
  }

  // Sum sigils & stack traits by trait name
  const traitStacks = {};
  const activeSigils = sigilIds.map((gid) => SIGIL_POOL.find((g) => g.id === gid)).filter(Boolean);
  for (const sg of activeSigils) {
    if (!traitStacks[sg.trait]) {
      traitStacks[sg.trait] = {
        trait: sg.trait,
        totalLevel: 0,
        count: 0,
        sources: [],
      };
    }
    traitStacks[sg.trait].totalLevel += sg.level;
    traitStacks[sg.trait].count += 1;
    traitStacks[sg.trait].sources.push(sg);
  }

  const traitSummary = Object.values(traitStacks)
    .sort((a, b) => b.totalLevel - a.totalLevel)
    .map((entry) => {
      const def = TRAIT_DEFINITIONS[entry.trait];
      const bonus = def ? def.calc(entry.totalLevel) : { atk: 0, hp: 0, crit: 0, critDmg: 0, cdr: 0, ougiGain: 0, power: 0 };
      atk += bonus.atk;
      hp += bonus.hp;
      crit += bonus.crit;
      critDmg += bonus.critDmg;
      cdr += bonus.cdr;
      ougiGain += bonus.ougiGain;
      power += bonus.power;
      return {
        ...entry,
        category: def ? def.category : 'atk',
        effectText: def ? def.unitDesc(entry.totalLevel) : '',
      };
    });

  return {
    hp: Math.round(hp),
    atk: Math.round(atk),
    crit: Number(crit.toFixed(1)),
    critDmg: Math.round(critDmg),
    cdr: Number(cdr.toFixed(1)),
    ougiGain: Math.round(ougiGain),
    power: Math.round(power),
    activeSkills,
    activeSigils,
    traitSummary,
  };
}
