/**
 * Complete Game Data Model for 《浮空群岛传说 / Legend of the Floating Isles》
 * Strictly matches prompt §2.1–2.3 characters, weapons, elements, quests, and lore.
 */

export const ELEMENT_META = {
  fire: { id: 'fire', cn: '火', en: 'FIRE' },
  water: { id: 'water', cn: '水', en: 'WATER' },
  earth: { id: 'earth', cn: '土', en: 'EARTH' },
  wind: { id: 'wind', cn: '风', en: 'WIND' },
  light: { id: 'light', cn: '光', en: 'LIGHT' },
  dark: { id: 'dark', cn: '暗', en: 'DARK' },
};

export const WEAPON_META = {
  sword: { id: 'sword', cn: '单手剑' },
  spear: { id: 'spear', cn: '长枪' },
  staff: { id: 'staff', cn: '法杖' },
  axe: { id: 'axe', cn: '大斧' },
  twin_daggers: { id: 'twin_daggers', cn: '双刀' },
  dual_pistols: { id: 'dual_pistols', cn: '双枪' },
};

export const RARITY_META = {
  copper: { id: 'copper', cn: '铜', en: 'BRONZE' },
  silver: { id: 'silver', cn: '银', en: 'SILVER' },
  gold: { id: 'gold', cn: '金', en: 'GOLD' },
};

export const DIFFICULTY_TIERS = [
  { id: 'normal', cn: '普通', en: 'NORMAL' },
  { id: 'hard', cn: '困难', en: 'HARD' },
  { id: 'extreme', cn: '极难', en: 'EXTREME' },
  { id: 'legend', cn: '传说', en: 'LEGEND' },
];

export const LORE_GLOSSARY = {
  空行者: {
    term: '空行者',
    category: 'WORLD LORE // SKYWARD GUILD',
    desc: '驾驶飞空艇往返于浮空群岛之间，承接公会讨伐委托并守护航道平衡的冒险者。以飞空艇「晨星号」为核心的艾琳小队正是新锐空行者之一。',
  },
  天渊兽: {
    term: '天渊兽',
    category: 'THREAT // ANCIENT BEHEMOTH',
    desc: '沉睡在群岛地脉深处的远古巨兽。近期群岛浮力核心陆续异动，多头天渊兽接连苏醒，其暴走正令岛屿的空域平衡面临崩坏危机。',
  },
  浮空群岛: {
    term: '浮空群岛',
    category: 'GEOGRAPHY // AETHER ARCHIPELAGO',
    desc: '漂浮在无边云海之上的数千座岛屿总称，借由地脉晶核悬浮于苍穹，各自孕育出迥异的风土与元素生态。',
  },
  晨星号: {
    term: '晨星号',
    category: 'AIRSHIP // FLAGSHIP VESSEL',
    desc: '艾琳一行人驾驶的双翼高速飞空艇。不仅能在火山烈风等极端空域航行，更承载着探寻「云海之下未知大地」传说的使命。',
  },
};

export const STORY_SCRIPT = [
  {
    speaker: '艾琳',
    role: '晨星号船长 · 风之剑士',
    element: 'wind',
    scene: '晨星号 · 舰桥瞭望甲板',
    text: '罗克，把罗盘再往南偏三度！火山岛上空的乱流比公会情报还要猛烈——作为{空行者}，这趟委托可不容有失。',
    tokens: [
      { type: 'text', value: '罗克，把罗盘再往南偏三度！火山岛上空的乱流比公会情报还要猛烈——作为' },
      { type: 'lore', term: '空行者' },
      { type: 'text', value: '，这趟委托可不容有失。' },
    ],
  },
  {
    speaker: '罗克',
    role: '护卫先锋 · 炎枪士',
    element: 'fire',
    scene: '晨星号 · 舰桥瞭望甲板',
    text: '雷达读数已经突破警戒线了！熔岩竞技场深处那头{天渊兽}刚刚睁眼，{晨星号}的护盾得全功率展开。',
    tokens: [
      { type: 'text', value: '雷达读数已经突破警戒线了！熔岩竞技场深处那头' },
      { type: 'lore', term: '天渊兽' },
      { type: 'text', value: '刚刚睁眼，' },
      { type: 'lore', term: '晨星号' },
      { type: 'text', value: '的护盾得全功率展开。' },
    ],
  },
  {
    speaker: '希娅',
    role: '星象导士 · 苍水之杖',
    element: 'water',
    scene: '晨星号 · 舰桥瞭望甲板',
    text: '火元素浓度正在吞噬周围的{浮空群岛}地脉……只要先以水属性法术压制它的炎冠，就能夺回战局主动权。',
    tokens: [
      { type: 'text', value: '火元素浓度正在吞噬周围的' },
      { type: 'lore', term: '浮空群岛' },
      { type: 'text', value: '地脉……只要先以水属性法术压制它的炎冠，就能夺回战局主动权。' },
    ],
  },
];

export const CHAPTER_CARD = {
  chapterNum: 'CHAPTER III // 第三章',
  title: '熔炉云海的咆哮',
  subtitle: 'Roar Above the Molten Caldera — 讨伐「焰冠龙 伊格瑞斯」',
};

export const SIGIL_INVENTORY = [
  { id: 'sig-crit-5', name: '苍穹锐眼之印', trait: '暴击伤害', level: 5, rarity: 'gold', icon: 'sigil', atk: 110, hp: 0, crit: 4, brk: 2 },
  { id: 'sig-crit-4', name: '猎鹰凝视之印', trait: '暴击伤害', level: 4, rarity: 'silver', icon: 'sigil', atk: 70, hp: 0, crit: 3, brk: 1 },
  { id: 'sig-gale-5', name: '苍岚追击之印', trait: '追击·疾风', level: 5, rarity: 'gold', icon: 'crystal', atk: 145, hp: 180, crit: 5, brk: 4 },
  { id: 'sig-gale-4', name: '疾风连斩之印', trait: '追击·疾风', level: 4, rarity: 'silver', icon: 'crystal', atk: 95, hp: 120, crit: 3, brk: 2 },
  { id: 'sig-atk-6', name: '晨星勇武之印', trait: '攻击强化', level: 6, rarity: 'gold', icon: 'core', atk: 195, hp: 0, crit: 2, brk: 2 },
  { id: 'sig-atk-4', name: '铁锋锻打之印', trait: '攻击强化', level: 4, rarity: 'copper', icon: 'core', atk: 90, hp: 0, crit: 1, brk: 1 },
  { id: 'sig-brk-5', name: '碎冠破甲之印', trait: '破防特化', level: 5, rarity: 'gold', icon: 'scale', atk: 85, hp: 220, crit: 2, brk: 12 },
  { id: 'sig-ult-5', name: '天脉共鸣之印', trait: '奥义加速', level: 5, rarity: 'silver', icon: 'sigil', atk: 75, hp: 260, crit: 3, brk: 4 },
  { id: 'sig-weak-5', name: '渊海穿弱之印', trait: '弱点追伤', level: 5, rarity: 'gold', icon: 'crystal', atk: 135, hp: 140, crit: 4, brk: 6 },
  { id: 'sig-guard-4', name: '玄岩壁垒之印', trait: '坚韧守护', level: 4, rarity: 'copper', atk: 40, hp: 520, crit: 0, brk: 3 },
];

export const CHARACTERS = [
  {
    id: 'erin',
    name: '艾琳',
    title: '晨星号船长',
    weapon: 'sword',
    element: 'wind',
    level: 54,
    expPct: 78,
    baseStats: { hp: 4620, atk: 1840, crit: 28, brk: 18, elem: 24 },
    weaponGear: { name: '苍穹风语剑 · 改', level: 60, atkBonus: 620, elemBonus: 12 },
    ultimateName: '苍穹疾风·断空一闪',
    ultimateFinisher: '终末风皇·万象穿空烈风破',
    ultimateQuote: '「乘着晨星之风，斩开前方的云海！」',
    skills: [
      { id: 'erin-s1', name: '疾风连斩', cd: 6, icon: 'slash', powerMod: 320, atkMod: 40, critMod: 2, desc: '高速五连风刃突刺，快速积攒奥义与连携值。' },
      { id: 'erin-s2', name: '苍岚突袭', cd: 10, icon: 'pierce', powerMod: 410, atkMod: 65, critMod: 3, desc: '腾空俯冲破甲斩击，大幅削减超载模式槽。' },
      { id: 'erin-s3', name: '风壁护佑', cd: 14, icon: 'shield', powerMod: 280, atkMod: 20, critMod: 0, desc: '展开风之障壁，减轻全队伤害并提升闪避判定。' },
      { id: 'erin-s4', name: '裂空剑舞', cd: 16, icon: 'burst', powerMod: 520, atkMod: 95, critMod: 6, desc: '释放旋涡剑气风暴，命中破防首领时造成巨额追击。' },
      { id: 'erin-s5', name: '苍穹风暴', cd: 12, icon: 'whirlwind', powerMod: 490, atkMod: 140, critMod: 5, desc: '唤起高阶龙卷剑域，持续削减首领模式槽并提升暴击率。' },
      { id: 'erin-s6', name: '风行励战', cd: 18, icon: 'buff', powerMod: 360, atkMod: 75, critMod: 4, desc: '吹响风之号角，全队攻击与连携积攒速度大幅提高。' },
    ],
    equippedSkills: ['erin-s1', 'erin-s2', 'erin-s3', 'erin-s4'],
    equippedSigils: ['sig-crit-5', 'sig-gale-4', 'sig-atk-4', 'sig-ult-5'],
  },
  {
    id: 'rock',
    name: '罗克',
    title: '红莲破阵枪',
    weapon: 'spear',
    element: 'fire',
    level: 53,
    expPct: 64,
    baseStats: { hp: 4880, atk: 1790, crit: 24, brk: 21, elem: 22 },
    weaponGear: { name: '炽阳破军枪', level: 58, atkBonus: 590, elemBonus: 10 },
    ultimateName: '烈焰穿云·红莲突刺',
    ultimateQuote: '「这把长枪，只为穿透绝望而燃！」',
    skills: [
      { id: 'rock-s1', name: '焰枪连刺', cd: 7, icon: 'pierce', powerMod: 340, atkMod: 50, critMod: 2, desc: '向前突进七连刺，施加持续灼烧效果。' },
      { id: 'rock-s2', name: '红莲螺旋', cd: 12, icon: 'whirlwind', powerMod: 440, atkMod: 80, critMod: 4, desc: '旋转火焰长枪横扫周围，造成范围火属性伤害。' },
      { id: 'rock-s3', name: '战吼鼓舞', cd: 16, icon: 'buff', powerMod: 300, atkMod: 45, critMod: 2, desc: '激发小队斗志，全队攻击力提升 15%。' },
      { id: 'rock-s4', name: '崩山贯日', cd: 18, icon: 'burst', powerMod: 540, atkMod: 110, critMod: 5, desc: '蓄力跃起轰击地面，高额削减敌方韧性。' },
      { id: 'rock-s5', name: '爆炎冲锋', cd: 11, icon: 'slash', powerMod: 410, atkMod: 90, critMod: 4, desc: '化作火流星强行突入，打断首领蓄力动作。' },
      { id: 'rock-s6', name: '不屈枪阵', cd: 15, icon: 'shield', powerMod: 310, atkMod: 35, critMod: 1, desc: '架起防御枪阵并反击正面来袭的攻击。' },
    ],
    equippedSkills: ['rock-s1', 'rock-s2', 'rock-s3', 'rock-s4'],
    equippedSigils: ['sig-atk-6', 'sig-crit-4', 'sig-brk-5', 'sig-guard-4'],
  },
  {
    id: 'shea',
    name: '希娅',
    title: '苍海星象师',
    weapon: 'staff',
    element: 'water',
    level: 53,
    expPct: 71,
    baseStats: { hp: 4120, atk: 1910, crit: 26, brk: 16, elem: 32 },
    weaponGear: { name: '苍泪潮汐法杖', level: 59, atkBonus: 610, elemBonus: 18 },
    ultimateName: '苍海叹息·极冰星雨',
    ultimateQuote: '「星潮汇聚，为焰海降下冰封的静谧。」',
    skills: [
      { id: 'shea-s1', name: '冰晶星落', cd: 8, icon: 'burst', powerMod: 390, atkMod: 70, critMod: 3, desc: '召唤水属性冰晶坠落，精准打击火属性弱点。' },
      { id: 'shea-s2', name: '潮汐涌流', cd: 11, icon: 'whirlwind', powerMod: 430, atkMod: 85, critMod: 4, desc: '释放高压水漩，大幅提升连携值。' },
      { id: 'shea-s3', name: '苍海治愈', cd: 15, icon: 'buff', powerMod: 350, atkMod: 30, critMod: 0, desc: '恢复全队生命并解除异常状态。' },
      { id: 'shea-s4', name: '极寒领域', cd: 17, icon: 'pierce', powerMod: 510, atkMod: 105, critMod: 6, desc: '冻结脚下战场，降低首领行动速度与耐性。' },
      { id: 'shea-s5', name: '星海祈愿', cd: 14, icon: 'shield', powerMod: 330, atkMod: 50, critMod: 2, desc: '为友军施加水膜护盾并加速奥义槽充能。' },
      { id: 'shea-s6', name: '深蓝瀑斩', cd: 10, icon: 'slash', powerMod: 420, atkMod: 90, critMod: 4, desc: '凝聚高压水刃贯穿目标弱点核心。' },
    ],
    equippedSkills: ['shea-s1', 'shea-s2', 'shea-s3', 'shea-s4'],
    equippedSigils: ['sig-weak-5', 'sig-ult-5', 'sig-crit-4', 'sig-atk-4'],
  },
  {
    id: 'bardo',
    name: '巴尔多',
    title: '撼地重斧手',
    weapon: 'axe',
    element: 'earth',
    level: 52,
    expPct: 55,
    baseStats: { hp: 5840, atk: 1720, crit: 20, brk: 34, elem: 18 },
    weaponGear: { name: '磐岩裂地巨斧', level: 57, atkBonus: 580, elemBonus: 8 },
    ultimateName: '裂岳崩岩·泰坦重锤',
    ultimateQuote: '「哪怕是天渊巨龙，老子一斧照样劈翻！」',
    skills: [
      { id: 'bardo-s1', name: '裂地重劈', cd: 9, icon: 'slash', powerMod: 380, atkMod: 60, critMod: 2, desc: '沉重垂直劈砍，对超载槽造成极高削减。' },
      { id: 'bardo-s2', name: '岩铠壁垒', cd: 14, icon: 'shield', powerMod: 320, atkMod: 25, critMod: 0, desc: '展开霸体护甲并吸引首领仇恨。' },
      { id: 'bardo-s3', name: '旋风粉碎', cd: 13, icon: 'whirlwind', powerMod: 450, atkMod: 85, critMod: 3, desc: '挥舞巨斧连续回旋，震碎周边熔岩甲壳。' },
      { id: 'bardo-s4', name: '泰坦震击', cd: 19, icon: 'burst', powerMod: 530, atkMod: 95, critMod: 4, desc: '蓄力引爆岩脉冲击波，强力推进破防进度。' },
      { id: 'bardo-s5', name: '地脉怒吼', cd: 15, icon: 'buff', powerMod: 340, atkMod: 55, critMod: 2, desc: '提升全队防御力与破防系数 20%。' },
      { id: 'bardo-s6', name: '断岩投斧', cd: 10, icon: 'pierce', powerMod: 390, atkMod: 75, critMod: 3, desc: '远程投掷旋转战斧击落空中目标。' },
    ],
    equippedSkills: ['bardo-s1', 'bardo-s2', 'bardo-s3', 'bardo-s4'],
    equippedSigils: ['sig-brk-5', 'sig-guard-4', 'sig-atk-4', 'sig-crit-4'],
  },
  {
    id: 'rin',
    name: '凛',
    title: '影月暗杀者',
    weapon: 'twin_daggers',
    element: 'dark',
    level: 52,
    expPct: 42,
    baseStats: { hp: 4050, atk: 1960, crit: 36, brk: 19, elem: 25 },
    weaponGear: { name: '夜鸦双星短刃', level: 57, atkBonus: 605, elemBonus: 14 },
    ultimateName: '无影绝斩·深渊夜樱',
    ultimateQuote: '「影子不会迟疑，一瞬间足矣。」',
    skills: [
      { id: 'rin-s1', name: '暗影瞬步', cd: 6, icon: 'pierce', powerMod: 360, atkMod: 65, critMod: 5, desc: '闪现至首领背后并打出必爆背刺。' },
      { id: 'rin-s2', name: '夜樱乱舞', cd: 11, icon: 'slash', powerMod: 470, atkMod: 95, critMod: 7, desc: '高速十二段双刀连斩，暴击率极高。' },
      { id: 'rin-s3', name: '幽幕隐匿', cd: 14, icon: 'buff', powerMod: 310, atkMod: 45, critMod: 4, desc: '降低自身仇恨并大幅强化下次技能伤害。' },
      { id: 'rin-s4', name: '蚀月终焉', cd: 17, icon: 'burst', powerMod: 560, atkMod: 115, critMod: 8, desc: '释放交叉暗刃，对低血量敌人附加斩杀伤害。' },
      { id: 'rin-s5', name: '影分身连击', cd: 12, icon: 'whirlwind', powerMod: 430, atkMod: 80, critMod: 5, desc: '留下一道残影协同施放暗属性连击。' },
      { id: 'rin-s6', name: '黑雾截击', cd: 13, icon: 'shield', powerMod: 320, atkMod: 40, critMod: 3, desc: '识破敌方攻击并触发高速反制。' },
    ],
    equippedSkills: ['rin-s1', 'rin-s2', 'rin-s3', 'rin-s4'],
    equippedSigils: ['sig-crit-5', 'sig-crit-4', 'sig-atk-4', 'sig-gale-4'],
  },
  {
    id: 'viola',
    name: '薇奥拉',
    title: '圣辉双枪手',
    weapon: 'dual_pistols',
    element: 'light',
    level: 52,
    expPct: 49,
    baseStats: { hp: 4280, atk: 1850, crit: 30, brk: 22, elem: 27 },
    weaponGear: { name: '黎明祈光双铳', level: 57, atkBonus: 595, elemBonus: 15 },
    ultimateName: '圣辉齐射·穹顶极光',
    ultimateQuote: '「瞄准完毕，让光之弹雨洗礼战场吧！」',
    skills: [
      { id: 'viola-s1', name: '连射星弹', cd: 6, icon: 'pierce', powerMod: 340, atkMod: 55, critMod: 4, desc: '双枪高速倾泻光弹，远距离稳步削减韧性。' },
      { id: 'viola-s2', name: '散华榴弹', cd: 11, icon: 'burst', powerMod: 440, atkMod: 85, critMod: 4, desc: '发射贯穿型圣光榴弹并引爆弱点标记。' },
      { id: 'viola-s3', name: '精密校准', cd: 15, icon: 'buff', powerMod: 310, atkMod: 50, critMod: 6, desc: '锁定弱点区域，暴击伤害提升 25%。' },
      { id: 'viola-s4', name: '天穹审判炮', cd: 18, icon: 'whirlwind', powerMod: 535, atkMod: 105, critMod: 5, desc: '组装双枪释放高出力贯通光束。' },
      { id: 'viola-s5', name: '后跃扫射', cd: 9, icon: 'slash', powerMod: 370, atkMod: 65, critMod: 3, desc: '灵巧后撤拉开身位同时覆盖火力压制。' },
      { id: 'viola-s6', name: '光盾信号弹', cd: 14, icon: 'shield', powerMod: 295, atkMod: 35, critMod: 2, desc: '向地面发射光辉弹幕，为队友提供减伤护幕。' },
    ],
    equippedSkills: ['viola-s1', 'viola-s2', 'viola-s3', 'viola-s4'],
    equippedSigils: ['sig-crit-4', 'sig-ult-5', 'sig-weak-5', 'sig-atk-4'],
  },
];

export const QUESTS = [
  // 普通
  {
    id: 'q-norm-1',
    difficulty: 'normal',
    name: '晨风群岛航道巡逻',
    type: 'sweep',
    typeName: '空域扫荡',
    location: '青风浮岛 · 外环云礁',
    recPower: 9200,
    bossName: '苍空巨翼 维尔加',
    bossTitle: '狂风巡游者',
    bossLevel: 32,
    bossElement: 'wind',
    weakness: 'fire',
    objective: '清除航道周边的翼龙群并驱逐领头魔物，确保补给飞空艇顺利通行。',
    mainReward: { name: '青风羽翼碎片', rarity: 'copper', icon: 'scale' },
    rewards: [
      { name: '青风羽翼碎片 ×4', rarity: 'copper', icon: 'scale' },
      { name: '徽印：铁锋锻打 Lv.3', rarity: 'copper', icon: 'sigil' },
      { name: '空行者徽章 ×2', rarity: 'silver', icon: 'core' },
      { name: '古代风晶核', rarity: 'silver', icon: 'crystal' },
    ],
  },
  {
    id: 'q-norm-2',
    difficulty: 'normal',
    name: '沉睡钟塔的守望者',
    type: 'defense',
    typeName: '遗迹守护',
    location: '白石浮岛 · 古代星象塔',
    recPower: 11400,
    bossName: '石像巨兵 巴斯特',
    bossTitle: '星塔遗迹卫士',
    bossLevel: 36,
    bossElement: 'earth',
    weakness: 'wind',
    objective: '保护古代浮力晶柱不被魔物群破坏，击破复苏的古代石像机关。',
    mainReward: { name: '星象塔石芯', rarity: 'silver', icon: 'core' },
    rewards: [
      { name: '星象塔石芯 ×2', rarity: 'silver', icon: 'core' },
      { name: '徽印：玄岩壁垒 Lv.4', rarity: 'copper', icon: 'sigil' },
      { name: '精炼研磨石 ×6', rarity: 'copper', icon: 'crystal' },
      { name: '风脉残片 ×3', rarity: 'silver', icon: 'scale' },
    ],
  },
  // 困难
  {
    id: 'q-hard-1',
    difficulty: 'hard',
    name: '深雾峡谷的雷鸣狼王',
    type: 'boss',
    typeName: '首领讨伐',
    location: '雷鸣岛 · 断崖祭坛',
    recPower: 14800,
    bossName: '天渊兽 · 苍雷狼 芬里尔',
    bossTitle: '奔雷猎杀者',
    bossLevel: 46,
    bossElement: 'light',
    weakness: 'earth',
    objective: '迎战盘踞在雷鸣祭坛的疾驰天渊兽，打断其超载蓄电并完成讨伐。',
    mainReward: { name: '雷狼的苍电牙', rarity: 'silver', icon: 'crystal' },
    rewards: [
      { name: '雷狼的苍电牙 ×2', rarity: 'silver', icon: 'crystal' },
      { name: '徽印：猎鹰凝视 Lv.4', rarity: 'silver', icon: 'sigil' },
      { name: '星尘辉石 ×3', rarity: 'silver', icon: 'core' },
      { name: '苍雷纹章', rarity: 'gold', icon: 'core' },
    ],
  },
  {
    id: 'q-hard-2',
    difficulty: 'hard',
    name: '冰晶海沟的潜伏巨影',
    type: 'boss',
    typeName: '首领讨伐',
    location: '霜冠浮岛 · 冰镜大裂谷',
    recPower: 15600,
    bossName: '天渊兽 · 冰甲巨鲸 利维亚',
    bossTitle: '永冻深渊之主',
    bossLevel: 48,
    bossElement: 'water',
    weakness: 'fire',
    objective: '击碎潜航冰鲸背部的厚重霜甲，阻止其撞击岛屿核心。',
    mainReward: { name: '永冻深渊结晶', rarity: 'silver', icon: 'crystal' },
    rewards: [
      { name: '永冻深渊结晶 ×2', rarity: 'silver', icon: 'crystal' },
      { name: '徽印：疾风连斩 Lv.4', rarity: 'silver', icon: 'sigil' },
      { name: '寒霜龙鳞 ×5', rarity: 'copper', icon: 'scale' },
      { name: '苍水星核', rarity: 'gold', icon: 'core' },
    ],
  },
  // 极难 (Default Showcase Quest)
  {
    id: 'q-ext-1',
    difficulty: 'extreme',
    name: '熔炉之巅的咆哮',
    type: 'boss',
    typeName: '首领讨伐',
    location: '火山岛 · 熔岩竞技场',
    recPower: 18500,
    bossName: '天渊兽 · 焰冠龙 伊格瑞斯',
    bossTitle: '熔炉之巅的霸主',
    bossLevel: 58,
    bossElement: 'fire',
    weakness: 'water',
    objective: '正面迎战苏醒于火山岛熔岩竞技场的天渊兽「焰冠龙 伊格瑞斯」。活用水属性弱点打击与全员连锁奥义击破其超载态！',
    mainReward: { name: '炎龙的苍炎核心', rarity: 'gold', icon: 'core' },
    rewards: [
      { name: '炎龙的苍炎核心 ×1', rarity: 'gold', icon: 'core' },
      { name: '徽印：苍岚追击 Lv.5', rarity: 'gold', icon: 'sigil' },
      { name: '星尘辉石 ×3', rarity: 'silver', icon: 'crystal' },
      { name: '灼热龙鳞 ×5', rarity: 'copper', icon: 'scale' },
    ],
  },
  {
    id: 'q-ext-2',
    difficulty: 'extreme',
    name: '暗蚀圣殿的堕天翼',
    type: 'boss',
    typeName: '首领讨伐',
    location: '暮影孤岛 · 沉没圣堂',
    recPower: 19400,
    bossName: '天渊兽 · 晦暗羽蛇 诺克图斯',
    bossTitle: '永夜吞光者',
    bossLevel: 60,
    bossElement: 'dark',
    weakness: 'light',
    objective: '突入暗雾笼罩的古代圣堂，击破以光属性为弱点的堕天翼天渊兽。',
    mainReward: { name: '永夜暗羽核心', rarity: 'gold', icon: 'core' },
    rewards: [
      { name: '永夜暗羽核心 ×1', rarity: 'gold', icon: 'core' },
      { name: '徽印：天脉共鸣 Lv.5', rarity: 'silver', icon: 'sigil' },
      { name: '暗影星砂 ×4', rarity: 'silver', icon: 'crystal' },
      { name: '破损古盾片 ×6', rarity: 'copper', icon: 'scale' },
    ],
  },
  // 传说
  {
    id: 'q-leg-1',
    difficulty: 'legend',
    name: '云海彼端的终末之翼',
    type: 'boss',
    typeName: '首领讨伐',
    location: '星穹尽头 · 古神祭坛',
    recPower: 23800,
    bossName: '始源天渊兽 · 苍穹神龙 阿斯特拉',
    bossTitle: '守护云海边界的远古龙神',
    bossLevel: 70,
    bossElement: 'light',
    weakness: 'dark',
    objective: '面向顶尖空行者的终极试炼，跨越连携与全员连锁极限，见证云海之下的真相。',
    mainReward: { name: '阿斯特拉的苍穹之瞳', rarity: 'gold', icon: 'core' },
    rewards: [
      { name: '阿斯特拉的苍穹之瞳 ×1', rarity: 'gold', icon: 'core' },
      { name: '徽印：苍穹锐眼 Lv.5', rarity: 'gold', icon: 'sigil' },
      { name: '徽印：渊海穿弱 Lv.5', rarity: 'gold', icon: 'sigil' },
      { name: '星穹古金块 ×3', rarity: 'silver', icon: 'crystal' },
    ],
  },
];

export const RESULT_DATA = {
  questName: '熔炉之巅的咆哮 · 极难',
  clearTime: '02:36.42',
  rank: 'S+',
  expGain: 14800,
  contributors: [
    { id: 'erin', name: '艾琳', element: 'wind', damage: 1482400, breakScore: 42800, mvp: true },
    { id: 'rock', name: '罗克', element: 'fire', damage: 964200, breakScore: 31500, mvp: false },
    { id: 'shea', name: '希娅', element: 'water', damage: 1218600, breakScore: 28900, mvp: false },
    { id: 'bardo', name: '巴尔多', element: 'earth', damage: 742100, breakScore: 58400, mvp: false },
  ],
  chests: [
    {
      id: 'chest-copper',
      rarity: 'copper',
      title: '铜宝箱 · 讨伐战利品',
      drops: [
        { name: '灼热龙鳞 ×5', rarity: 'copper', icon: 'scale' },
        { name: '徽印：铁锋锻打 Lv.4', rarity: 'copper', icon: 'sigil' },
      ],
    },
    {
      id: 'chest-silver',
      rarity: 'silver',
      title: '银宝箱 · 部位破坏报酬',
      drops: [
        { name: '星尘辉石 ×3', rarity: 'silver', icon: 'crystal' },
        { name: '徽印：猎鹰凝视 Lv.4', rarity: 'silver', icon: 'sigil' },
      ],
    },
    {
      id: 'chest-gold',
      rarity: 'gold',
      title: '金宝箱 · S+ 最高评价密藏',
      drops: [
        { name: '炎龙的苍炎核心 ×1', rarity: 'gold', icon: 'core' },
        { name: '徽印：苍岚追击 Lv.5', rarity: 'gold', icon: 'sigil' },
      ],
    },
  ],
};

export function getSigilById(id) {
  return SIGIL_INVENTORY.find((s) => s.id === id) || SIGIL_INVENTORY[0];
}

export function getCharacterById(id) {
  return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
}

/**
 * Compute full stats, total combat power, and stacked sigil traits for a character.
 * Supports optional preview overrides (for real-time +/- stat diff previews).
 */
export function computeCharacterStats(char, overrides = null) {
  const skillIds = (overrides && overrides.equippedSkills) || char.equippedSkills;
  const sigilIds = (overrides && overrides.equippedSigils) || char.equippedSigils;

  let hp = char.baseStats.hp;
  let atk = char.baseStats.atk + char.weaponGear.atkBonus;
  let crit = char.baseStats.crit;
  let brk = char.baseStats.brk;
  const elem = char.baseStats.elem + char.weaponGear.elemBonus;

  let skillPower = 0;
  for (const sid of skillIds) {
    const sk = char.skills.find((s) => s.id === sid);
    if (sk) {
      atk += sk.atkMod;
      crit += sk.critMod;
      skillPower += sk.powerMod;
    }
  }

  const traitMap = new Map();
  for (const sgId of sigilIds) {
    const sg = getSigilById(sgId);
    atk += sg.atk;
    hp += sg.hp;
    crit += sg.crit;
    brk += sg.brk;

    const prev = traitMap.get(sg.trait) || { trait: sg.trait, levels: [], totalLevel: 0, cap: 15 };
    prev.levels.push(sg.level);
    prev.totalLevel = Math.min(prev.cap, prev.totalLevel + sg.level);
    traitMap.set(sg.trait, prev);
  }

  // Stacked trait bonuses (demonstrates real synergy!)
  let traitPowerBonus = 0;
  for (const t of traitMap.values()) {
    traitPowerBonus += t.totalLevel * 22;
    if (t.trait === '攻击强化') atk += t.totalLevel * 18;
    if (t.trait === '暴击伤害') crit += Math.floor(t.totalLevel * 0.6);
    if (t.trait === '破防特化') brk += t.totalLevel * 2;
  }

  const power = Math.round(atk * 0.74 + hp * 0.11 + crit * 11 + brk * 10 + elem * 9 + skillPower * 0.30 + traitPowerBonus);

  return {
    hp,
    atk,
    crit,
    brk,
    elem,
    power,
    traits: Array.from(traitMap.values()),
  };
}

export function computePartyPower(partyIds, charCustomizations = {}) {
  let total = 0;
  for (const cid of partyIds) {
    const char = getCharacterById(cid);
    const custom = charCustomizations[cid];
    total += computeCharacterStats(char, custom).power;
  }
  return total;
}
