/* 《浮空群岛传说》 Canonical Game Data */

export const ELEMENTS = {
  fire:  { id: 'fire',  name: '火', en: 'FIRE',  color: '#ef573b', soft: '#ff9c87', bg: '#45150e' },
  water: { id: 'water', name: '水', en: 'WATER', color: '#35b2f0', soft: '#9be0ff', bg: '#0c2b44' },
  earth: { id: 'earth', name: '土', en: 'EARTH', color: '#d29642', soft: '#f0cc8b', bg: '#3b270e' },
  wind:  { id: 'wind',  name: '风', en: 'WIND',  color: '#38d69c', soft: '#9af5d2', bg: '#0d3629' },
  light: { id: 'light', name: '光', en: 'LIGHT', color: '#f7d659', soft: '#fff1a8', bg: '#3d310c' },
  dark:  { id: 'dark',  name: '暗', en: 'DARK',  color: '#aa6ff2', soft: '#d9baff', bg: '#261442' },
};

export const RARITIES = {
  bronze: { id: 'bronze', name: '铜', en: 'BRONZE', pips: 1, color: '#c98656', hi: '#f0be96' },
  silver: { id: 'silver', name: '银', en: 'SILVER', pips: 2, color: '#a7bdd4', hi: '#e8f1fb' },
  gold:   { id: 'gold',   name: '金', en: 'GOLD',   pips: 3, color: '#e6b13e', hi: '#fff0a8' },
};

export const WEAPON_TYPES = {
  sword:      { id: 'sword',      name: '单手剑', en: 'Saber' },
  spear:      { id: 'spear',      name: '长枪',   en: 'Lance' },
  staff:      { id: 'staff',      name: '法杖',   en: 'Staff' },
  axe:        { id: 'axe',        name: '大斧',   en: 'Greataxe' },
  twinblades: { id: 'twinblades', name: '双刀',   en: 'Twinblades' },
  dualgun:    { id: 'dualgun',    name: '双枪',   en: 'Dual Pistols' },
};

export const QUEST_TYPES = {
  boss:     { id: 'boss',     name: '首领讨伐', en: 'BOSS HUNT' },
  escort:   { id: 'escort',   name: '空域护航', en: 'SKY ESCORT' },
  explore:  { id: 'explore',  name: '遗迹勘探', en: 'RUIN SURVEY' },
  swarm:    { id: 'swarm',    name: '群兽讨伐', en: 'HORDE CLEAR' },
};

export const SKILL_POOL = {
  eileen: [
    { id: 'ek1', name: '疾风突刺', icon: 'slash',  element: 'wind', cd: 8,  power: 240, breakPow: 38, atkBonus: 36, critBonus: 2, desc: '化作青岚高速突进，连续斩击敌人并提升 12% 移速。' },
    { id: 'ek2', name: '苍穹回旋', icon: 'vortex', element: 'wind', cd: 12, power: 360, breakPow: 62, atkBonus: 28, critBonus: 4, desc: '卷起双层旋风横扫四周，破防槽积蓄大幅上升。' },
    { id: 'ek3', name: '乘风破势', icon: 'gale',   element: 'wind', cd: 15, power: 420, breakPow: 95, atkBonus: 44, critBonus: 5, desc: '跃空重劈落下风刃，对超载中的首领造成双倍破防伤害。' },
    { id: 'ek4', name: '风盾庇护', icon: 'shield', element: 'wind', cd: 18, power: 160, breakPow: 24, atkBonus: 18, critBonus: 0, hpBonus: 320, desc: '唤起流风障壁，全队 8 秒内减伤 25% 并加速奥义积蓄。' },
    { id: 'ek5', name: '裂岚连华', icon: 'flurry', element: 'wind', cd: 14, power: 540, breakPow: 78, atkBonus: 98, critBonus: 8, desc: '释放五段残影连斩，最后一击必定触发风压暴击。' },
    { id: 'ek6', name: '天风裁决', icon: 'nova',   element: 'wind', cd: 20, power: 680, breakPow: 112, atkBonus: 115, critBonus: 6, desc: '凝聚云海气压斩出真空刃，极大幅度推进连携槽。' },
  ],
  rock: [
    { id: 'rk1', name: '烈焰贯刺', icon: 'thrust', element: 'fire', cd: 9,  power: 280, breakPow: 44, atkBonus: 45, critBonus: 2, desc: '长枪燃起炎芒直刺要害，附加持续灼烧效果。' },
    { id: 'rk2', name: '赤焰横扫', icon: 'slash',  element: 'fire', cd: 12, power: 340, breakPow: 58, atkBonus: 32, critBonus: 3, desc: '大弧度横扫火环，击退周围冲击波。' },
    { id: 'rk3', name: '流星坠枪', icon: 'meteor', element: 'fire', cd: 17, power: 510, breakPow: 86, atkBonus: 58, critBonus: 5, desc: '凌空坠击引爆火山岩屑，造成范围火焰爆裂。' },
    { id: 'rk4', name: '战意沸腾', icon: 'buff',   element: 'fire', cd: 22, power: 0,   breakPow: 20, atkBonus: 64, critBonus: 6, desc: '激励全队战意，12 秒内攻击力提升 20%。' },
  ],
  thea: [
    { id: 'tk1', name: '潮汐水箭', icon: 'water',  element: 'water', cd: 7,  power: 310, breakPow: 46, atkBonus: 42, critBonus: 3, desc: '发射三枚高压水弹，对火属性首领触发弱点倍伤。' },
    { id: 'tk2', name: '碧波治愈', icon: 'heal',   element: 'water', cd: 14, power: 0,   breakPow: 0,  atkBonus: 18, critBonus: 0, hpBonus: 420, desc: '降下清澈水雾，恢复全队 28% 生命并净化异常。' },
    { id: 'tk3', name: '沧澜星阵', icon: 'tidal',  element: 'water', cd: 16, power: 460, breakPow: 72, atkBonus: 52, critBonus: 4, desc: '展开漩涡法阵持续压制弱点，快速积蓄连携值。' },
    { id: 'tk4', name: '冰晶守护', icon: 'shield', element: 'water', cd: 19, power: 180, breakPow: 34, atkBonus: 24, critBonus: 1, hpBonus: 260, desc: '构筑冰棱光幕，提升全队水属性追击伤害。' },
  ],
  bardo: [
    { id: 'bk1', name: '裂岩重劈', icon: 'heavy',  element: 'earth', cd: 10, power: 360, breakPow: 82, atkBonus: 52, critBonus: 2, desc: '倾注全身重力劈落巨斧，削减巨量超载槽。' },
    { id: 'bk2', name: '大地震荡', icon: 'quake',  element: 'earth', cd: 14, power: 430, breakPow: 96, atkBonus: 40, critBonus: 2, desc: '轰击地面掀翻岩壁，震慑首领打断蓄力。' },
    { id: 'bk3', name: '磐石战吼', icon: 'shield', element: 'earth', cd: 20, power: 0,   breakPow: 30, atkBonus: 26, critBonus: 0, hpBonus: 540, desc: '凝聚岩甲护体，获得霸体并嘲讽首领攻击。' },
    { id: 'bk4', name: '断岳猛击', icon: 'meteor', element: 'earth', cd: 18, power: 580, breakPow: 118, atkBonus: 68, critBonus: 4, desc: '蓄势挥出毁灭一击，破防期间伤害追加 40%。' },
  ],
  rin: [
    { id: 'nk1', name: '暗影瞬斩', icon: 'flurry', element: 'dark', cd: 7,  power: 295, breakPow: 40, atkBonus: 54, critBonus: 7, desc: '瞬移至敌人背侧双刀齐落，背击暴击率大幅提高。' },
    { id: 'nk2', name: '蚀月双弧', icon: 'slash',  element: 'dark', cd: 11, power: 380, breakPow: 52, atkBonus: 46, critBonus: 6, desc: '交叉斩出暗紫新月刃，吸取少量生命。' },
    { id: 'nk3', name: '夜幕分身', icon: 'vortex', element: 'dark', cd: 16, power: 490, breakPow: 68, atkBonus: 62, critBonus: 8, desc: '唤出残影协同攻击 6 秒，连击速度翻倍。' },
    { id: 'nk4', name: '渊影绝息', icon: 'nova',   element: 'dark', cd: 19, power: 620, breakPow: 86, atkBonus: 70, critBonus: 9, desc: '聚敛暗能量引发裂隙爆炸，收割残血目标。' },
  ],
  viola: [
    { id: 'vk1', name: '辉光齐射', icon: 'shot',   element: 'light', cd: 8,  power: 270, breakPow: 42, atkBonus: 44, critBonus: 5, desc: '双枪高速点射光弹，远距离持续维持连击。' },
    { id: 'vk2', name: '耀斑爆弹', icon: 'nova',   element: 'light', cd: 13, power: 390, breakPow: 64, atkBonus: 50, critBonus: 4, desc: '发射圣光信标炸裂，短暂致盲周围敌群。' },
    { id: 'vk3', name: '晨曦洗礼', icon: 'heal',   element: 'light', cd: 17, power: 210, breakPow: 20, atkBonus: 28, critBonus: 3, hpBonus: 300, desc: '洒下金光雨露，恢复全队生命并提升暴击率。' },
    { id: 'vk4', name: '星轨连射', icon: 'flurry', element: 'light', cd: 15, power: 480, breakPow: 70, atkBonus: 60, critBonus: 7, desc: '绕场滑步倾泻十二发星光弹幕，充能效率极佳。' },
  ],
};

export const SIGIL_POOL = [
  { id: 'sg1',  trait: '暴击伤害', level: 12, max: 30, rarity: 'gold',   atk: 92,  hp: 180, crit: 6.5, critDmg: 18, brk: 8,  ultRate: 0,  desc: '暴击命中时的伤害倍率大幅提高。' },
  { id: 'sg2',  trait: '暴击伤害', level: 8,  max: 30, rarity: 'silver', atk: 54,  hp: 120, crit: 3.5, critDmg: 12, brk: 4,  ultRate: 0,  desc: '稳定强化暴击终伤输出。' },
  { id: 'sg3',  trait: '暴击伤害', level: 10, max: 30, rarity: 'gold',   atk: 78,  hp: 150, crit: 5.0, critDmg: 16, brk: 6,  ultRate: 2,  desc: '高纯度烈金徽印，叠加至 30 级达到巅峰。' },
  { id: 'sg4',  trait: '破防专注', level: 10, max: 30, rarity: 'silver', atk: 46,  hp: 210, crit: 1.5, critDmg: 4,  brk: 24, ultRate: 0,  desc: '对处于超载状态的首领削减更多模式槽。' },
  { id: 'sg5',  trait: '破防专注', level: 14, max: 30, rarity: 'gold',   atk: 84,  hp: 300, crit: 2.5, critDmg: 6,  brk: 38, ultRate: 4,  desc: '远古岩核铭文，极致加速首领破防。' },
  { id: 'sg6',  trait: '奥义加速', level: 9,  max: 25, rarity: 'silver', atk: 42,  hp: 160, crit: 2.0, critDmg: 0,  brk: 6,  ultRate: 14, desc: '普攻与技能命中时额外提升奥义充能效率。' },
  { id: 'sg7',  trait: '奥义加速', level: 15, max: 25, rarity: 'gold',   atk: 118, hp: 320, crit: 5.5, critDmg: 10, brk: 14, ultRate: 24, desc: '晨星航路秘藏徽印，使全队更快齐满连锁奥义。' },
  { id: 'sg8',  trait: '攻击强化', level: 7,  max: 30, rarity: 'bronze', atk: 38,  hp: 90,  crit: 1.0, critDmg: 2,  brk: 4,  ultRate: 2,  desc: '基础锻造徽印，直接提升基础攻击力。' },
  { id: 'sg9',  trait: '攻击强化', level: 11, max: 30, rarity: 'silver', atk: 76,  hp: 140, crit: 2.0, critDmg: 5,  brk: 8,  ultRate: 0,  desc: '刻有空行者纹章的攻击型徽印。' },
  { id: 'sg10', trait: '坚壁护心', level: 6,  max: 25, rarity: 'bronze', atk: 18,  hp: 420, crit: 0,   critDmg: 0,  brk: 10, ultRate: 4,  desc: '提高最大生命与受击韧性。' },
  { id: 'sg11', trait: '风压共鸣', level: 12, max: 20, rarity: 'gold',   atk: 104, hp: 200, crit: 4.5, critDmg: 14, brk: 18, ultRate: 8,  desc: '风属性伤害与连携槽上升速度显著增强。' },
  { id: 'sg12', trait: '弱点洞察', level: 9,  max: 25, rarity: 'silver', atk: 60,  hp: 130, crit: 4.0, critDmg: 8,  brk: 16, ultRate: 5,  desc: '攻击首领弱点属性时伤害额外提高 14%。' },
];

export const HEROES = [
  {
    id: 'eileen', name: '艾琳', en: 'EILEEN', role: '疾风剑士',
    weapon: 'sword', element: 'wind',
    level: 62, xp: 68, xpNext: 100,
    baseAtk: 1420, baseHp: 11400, baseDef: 640, baseCrit: 24.5, baseCritDmg: 168, baseBrk: 112, baseUltRate: 100,
    weaponInfo: { name: '晨风 · 苍岚细剑', level: '65 / 70', rarity: 'gold', element: 'wind', passive: '风压加速 · 技能冷却 -8%' },
    ultName: '苍岚裂空斩', ultSub: 'AZURE GALE CLEAVE',
    chainFinisher: '疾风千界 · 苍穹断岚', chainSub: 'EMERALD SKY-SEVERING TEMPEST',
    defaultSkills: ['ek1', 'ek2', 'ek3', 'ek4'],
    defaultSigils: ['sg1', 'sg2', 'sg4', 'sg6', 'sg8'],
    motif: 'compass-wing',
  },
  {
    id: 'rock', name: '罗克', en: 'ROCK', role: '炎枪先锋',
    weapon: 'spear', element: 'fire',
    level: 61, xp: 52, xpNext: 100,
    baseAtk: 1390, baseHp: 12100, baseDef: 690, baseCrit: 19.0, baseCritDmg: 158, baseBrk: 124, baseUltRate: 100,
    weaponInfo: { name: '烬翼 · 赤莲长枪', level: '60 / 70', rarity: 'gold', element: 'fire', passive: '灼焰追击 · 对超载增伤 +12%' },
    ultName: '炎枪破阵突', ultSub: 'CRIMSON LANCE BREAKER',
    chainFinisher: '焦炎万象 · 熔天坠日', chainSub: 'INFERNO ZENITH IMPACT',
    defaultSkills: ['rk1', 'rk2', 'rk3', 'rk4'],
    defaultSigils: ['sg9', 'sg2', 'sg4', 'sg6', 'sg10'],
    motif: 'flare-lance',
  },
  {
    id: 'thea', name: '希娅', en: 'THEA', role: '潮汐咏者',
    weapon: 'staff', element: 'water',
    level: 62, xp: 79, xpNext: 100,
    baseAtk: 1310, baseHp: 10600, baseDef: 590, baseCrit: 21.5, baseCritDmg: 162, baseBrk: 98, baseUltRate: 112,
    weaponInfo: { name: '海律 · 湛蓝星杖', level: '64 / 70', rarity: 'silver', element: 'water', passive: '弱点共鸣 · 水属性伤害 +16%' },
    ultName: '星潮咏叹调', ultSub: 'TIDAL STAR ARIA',
    chainFinisher: '沧海归墟 · 星渊倒流', chainSub: 'ABYSSAL TIDE CONVERGENCE',
    defaultSkills: ['tk1', 'tk2', 'tk3', 'tk4'],
    defaultSigils: ['sg12', 'sg6', 'sg9', 'sg2', 'sg10'],
    motif: 'tidal-astrolabe',
  },
  {
    id: 'bardo', name: '巴尔多', en: 'BARDO', role: '磐石破阵',
    weapon: 'axe', element: 'earth',
    level: 60, xp: 45, xpNext: 100,
    baseAtk: 1460, baseHp: 14800, baseDef: 840, baseCrit: 15.0, baseCritDmg: 150, baseBrk: 168, baseUltRate: 96,
    weaponInfo: { name: '断岳 · 古岩巨斧', level: '60 / 70', rarity: 'gold', element: 'earth', passive: '碎甲重击 · 破防值 +18%' },
    ultName: '裂地崩山击', ultSub: 'EARTHSHAKER CLEAVE',
    chainFinisher: '山崩地裂 · 泰坦神罚', chainSub: 'TITANIC TECTONIC CRUSH',
    defaultSkills: ['bk1', 'bk2', 'bk3', 'bk4'],
    defaultSigils: ['sg5', 'sg4', 'sg10', 'sg9', 'sg8'],
    motif: 'mountain-crest',
  },
  {
    id: 'rin', name: '凛', en: 'RIN', role: '夜刃影袭',
    weapon: 'twinblades', element: 'dark',
    level: 61, xp: 61, xpNext: 100,
    baseAtk: 1510, baseHp: 10200, baseDef: 550, baseCrit: 31.0, baseCritDmg: 182, baseBrk: 104, baseUltRate: 106,
    weaponInfo: { name: '幽影 · 蚀月双刃', level: '62 / 70', rarity: 'silver', element: 'dark', passive: '背击必锋 · 暴击率 +9%' },
    ultName: '影灭千刃舞', ultSub: 'ECLIPSE SHADOW DANCE',
    chainFinisher: '永夜星蚀 · 无间断影', chainSub: 'UMBRAL ECLIPSE FINALE',
    defaultSkills: ['nk1', 'nk2', 'nk3', 'nk4'],
    defaultSigils: ['sg1', 'sg3', 'sg6', 'sg9', 'sg8'],
    motif: 'eclipse-crescent',
  },
  {
    id: 'viola', name: '薇奥拉', en: 'VIOLA', role: '晨曦神射',
    weapon: 'dualgun', element: 'light',
    level: 60, xp: 34, xpNext: 100,
    baseAtk: 1380, baseHp: 10800, baseDef: 580, baseCrit: 26.5, baseCritDmg: 170, baseBrk: 108, baseUltRate: 108,
    weaponInfo: { name: '黎明 · 炽光双铳', level: '60 / 70', rarity: 'gold', element: 'light', passive: '光耀连击 · 连携槽获取 +12%' },
    ultName: '晨曦圣光弹幕', ultSub: 'DAYBREAK BARRAGE',
    chainFinisher: '圣辉倾落 · 穹光审判', chainSub: 'SOLAR JUDGEMENT RAIN',
    defaultSkills: ['vk1', 'vk2', 'vk3', 'vk4'],
    defaultSigils: ['sg7', 'sg1', 'sg2', 'sg9', 'sg10'],
    motif: 'solar-crosshair',
  },
];

export const QUEST_TIERS = [
  { id: 'normal',    name: '普通', en: 'NORMAL',    stars: 2, color: '#5ec9a7' },
  { id: 'hard',      name: '困难', en: 'HARD',      stars: 3, color: '#5cb4f2' },
  { id: 'extreme',   name: '极难', en: 'EXTREME',   stars: 4, color: '#ef7145' },
  { id: 'legendary', name: '传说', en: 'LEGENDARY', stars: 5, color: '#f5cf4f' },
];

export const QUESTS = [
  // 普通
  {
    id: 'q-n1', tier: 'normal', name: '风车谷的巡翼哨', type: 'escort', location: '碧空岛 · 风车回廊',
    recPower: 9200, timeLimit: '12:00', target: '护送晨星号补给艇通过风车回廊，击退骚扰的空贼无人机群。',
    boss: { name: '狂风巡守傀儡', title: '遗弃空域机兵', element: 'wind', weakness: 'fire', level: 34, trait: '高速冲锋 · 护盾展开' },
    mainReward: { name: '风岚锻材', rarity: 'bronze' },
    rewards: [
      { name: '风岚锻材', rarity: 'bronze', qty: '×6' },
      { name: '攻击强化徽印', rarity: 'bronze', qty: '×1' },
      { name: '晨星航路银币', rarity: 'silver', qty: '2,400' },
    ],
    cleared: true,
  },
  {
    id: 'q-n2', tier: 'normal', name: '云海灯塔的失音', type: 'explore', location: '白帆礁 · 观星塔',
    recPower: 10400, timeLimit: '15:00', target: '回收 3 枚古代星盘碎片，重启灯塔的浮力信标核心。',
    boss: { name: '蚀光浮游核', title: '古代信标寄生体', element: 'light', weakness: 'dark', level: 36, trait: '折射光束 · 分裂核心' },
    mainReward: { name: '星盘残片', rarity: 'silver' },
    rewards: [
      { name: '星盘残片', rarity: 'silver', qty: '×3' },
      { name: '坚壁护心徽印', rarity: 'bronze', qty: '×1' },
      { name: '补给药剂包', rarity: 'bronze', qty: '×4' },
    ],
    cleared: true,
  },
  // 困难
  {
    id: 'q-h1', tier: 'hard', name: '沉雾群岛的咆哮潮', type: 'swarm', location: '雾隐礁 · 潮汐平台',
    recPower: 14200, timeLimit: '15:00', target: '清空三波涌上甲板的潮汐魔物，守住飞空艇锚链塔。',
    boss: { name: '深潮铁甲巨蟹', title: '暗礁清道夫', element: 'water', weakness: 'earth', level: 52, trait: '重甲防御 · 泡沫冲击' },
    mainReward: { name: '海律结晶', rarity: 'silver' },
    rewards: [
      { name: '海律结晶', rarity: 'silver', qty: '×4' },
      { name: '破防专注徽印', rarity: 'silver', qty: '×1' },
      { name: '暴击伤害徽印', rarity: 'bronze', qty: '×2' },
    ],
    cleared: true,
  },
  {
    id: 'q-h2', tier: 'hard', name: '断崖遗迹的试炼钟', type: 'explore', location: '苍岩岛 · 古代钟楼',
    recPower: 15800, timeLimit: '18:00', target: '破解风蚀巨柱封印，压制苏醒的守卫魔像。',
    boss: { name: '磐岩古卫兵', title: '遗迹守护者', element: 'earth', weakness: 'wind', level: 55, trait: '震地重锤 · 超载硬化' },
    mainReward: { name: '古岩精髓', rarity: 'silver' },
    rewards: [
      { name: '古岩精髓', rarity: 'silver', qty: '×5' },
      { name: '奥义加速徽印', rarity: 'silver', qty: '×1' },
      { name: '武器精炼石', rarity: 'gold', qty: '×1' },
    ],
    cleared: false,
  },
  // 极难 (Demo default tier & quest!)
  {
    id: 'q-e1', tier: 'extreme', name: '熔炉之巅的咆哮', type: 'boss', location: '火山岛 · 熔岩竞技场',
    recPower: 18500, timeLimit: '15:00', target: '讨伐苏醒的天渊兽「焰冠龙 伊格瑞斯」，平息火山群岛的浮力紊乱。善用水属性攻击与全员连锁在超载阶段实施破防。',
    boss: { name: '焰冠龙 伊格瑞斯', title: '熔炉之巅的支配者', element: 'fire', weakness: 'water', level: 75, trait: '超载 · 熔岩爆裂 · 四层龙鳞' },
    mainReward: { name: '天渊龙核心', rarity: 'gold' },
    rewards: [
      { name: '天渊龙核心', rarity: 'gold', qty: '×1' },
      { name: '炎龙暴击徽印', rarity: 'gold', qty: '×1' },
      { name: '炽熔龙鳞', rarity: 'silver', qty: '×4' },
      { name: '熔炉精炼矿', rarity: 'bronze', qty: '×8' },
    ],
    cleared: false,
    featured: true,
  },
  {
    id: 'q-e2', tier: 'extreme', name: '雷云回廊的双翼影', type: 'boss', location: '黑云群岛 · 雷霆祭坛',
    recPower: 19200, timeLimit: '15:00', target: '迎击盘踞雷云风暴中的暗属性巨兽，保护主航路灯塔。',
    boss: { name: '影翼风暴龙', title: '裂空夜行者', element: 'dark', weakness: 'light', level: 76, trait: '瞬移突袭 · 暗蚀领域' },
    mainReward: { name: '暗蚀之羽', rarity: 'gold' },
    rewards: [
      { name: '暗蚀之羽', rarity: 'gold', qty: '×1' },
      { name: '弱点洞察徽印', rarity: 'silver', qty: '×2' },
      { name: '雷云结晶', rarity: 'bronze', qty: '×6' },
    ],
    cleared: false,
  },
  // 传说
  {
    id: 'q-l1', tier: 'legendary', name: '云海彼端的终焉誓', type: 'boss', location: '终焉浮岛 · 星坠王座',
    recPower: 24800, timeLimit: '20:00', target: '向潜伏于云海最深处的远古天渊兽发起挑战，揭开未知大地的大门。',
    boss: { name: '星坠原初巨龙', title: '云海深渊守望者', element: 'light', weakness: 'dark', level: 92, trait: '双重超载 · 星陨灭世' },
    mainReward: { name: '原初星核', rarity: 'gold' },
    rewards: [
      { name: '原初星核', rarity: 'gold', qty: '×1' },
      { name: '奥义加速 · 极', rarity: 'gold', qty: '×1' },
      { name: '晨星传说铭石', rarity: 'gold', qty: '×2' },
    ],
    cleared: false,
  },
  {
    id: 'q-l2', tier: 'legendary', name: '赤穹炼狱再临', type: 'boss', location: '火山岛 · 熔岩竞技场（真）',
    recPower: 26200, timeLimit: '18:00', target: '高热觉醒状态的焰冠龙 伊格瑞斯再次咆哮，考验小队终极连锁时机。',
    boss: { name: '焰冠龙 伊格瑞斯', title: '真 · 焚世冠冕', element: 'fire', weakness: 'water', level: 95, trait: '狂热超载 · 连锁破防' },
    mainReward: { name: '真炎龙印', rarity: 'gold' },
    rewards: [
      { name: '真炎龙印', rarity: 'gold', qty: '×1' },
      { name: '天渊龙核心', rarity: 'gold', qty: '×2' },
      { name: '炽熔龙鳞', rarity: 'silver', qty: '×6' },
    ],
    cleared: false,
  },
];

export const GLOSSARY = {
  '空行者': {
    cat: '势力与职业',
    en: 'SKYFARER',
    desc: '驾驶飞空艇往来于浮空群岛之间、承接公会委托并讨伐魔物的冒险者。他们是维系群岛航路与浮力平衡的先锋。',
  },
  '天渊兽': {
    cat: '远古威胁',
    en: 'SKY-ABYSSAL BEAST',
    desc: '沉睡在浮空群岛地脉深处的远古巨兽。近来不知为何接连苏醒，每一次咆哮都会令周围岛屿的浮力核心失衡。',
  },
  '晨星号': {
    cat: '飞空艇',
    en: 'MORNINGSTAR',
    desc: '艾琳一行人驾驶的双帆翼飞空艇，装备有风压助推引擎与可拆卸作战甲板，正追寻传说中「云海之下的未知大地」。',
  },
  '云海大地': {
    cat: '核心传说',
    en: 'THE VERDANT BELOW',
    desc: '古老航海志记载的神秘疆域：传说穿过万米浓云与风暴层后，存在一片广袤无际、无需浮力支撑的大地。',
  },
};

export const STORY_LINES = [
  {
    speaker: '艾琳', heroId: 'eileen',
    text: '前方火山岛的气压仪彻底失控了！作为<term="空行者">空行者</term>，我们不能放任航路被熔岩风暴切断。',
  },
  {
    speaker: '罗克', heroId: 'rock',
    text: '雷达上那团巨大的赤热反应——果然是沉睡在火山地脉里的<term="天渊兽">天渊兽</term>「焰冠龙 伊格瑞斯」！',
  },
  {
    speaker: '希娅', heroId: 'thea',
    text: '<term="晨星号">晨星号</term>的护盾正在承受上升气流。它的属性是火，弱点在「水」——等进入连携时刻，由我先压制它的焰壳。',
  },
  {
    speaker: '巴尔多', heroId: 'bardo',
    text: '哼，正好试一试这把巨斧的份量！只要扛过超载、抓住破防的瞬间，就能一鼓作气赢下通往<term="云海大地">云海大地</term>的航标！',
  },
];

export const CHAPTER_CARD = {
  no: 'CHAPTER I',
  cnNo: '第一章',
  title: '熔炉之上，群岛呼唤',
  sub: '飞空艇「晨星号」· 火山群岛航线',
};

export const RESULT_CHESTS = [
  {
    id: 'bronze', rarity: 'bronze', label: '铜宝箱', en: 'BRONZE CACHE',
    items: [
      { name: '熔炉精炼矿', rarity: 'bronze', icon: 'ore', qty: '×8' },
      { name: '攻击强化 · Lv.7', rarity: 'bronze', icon: 'sigil', qty: '徽印' },
    ],
  },
  {
    id: 'silver', rarity: 'silver', label: '银宝箱', en: 'SILVER RELIQUARY',
    items: [
      { name: '炽熔龙鳞', rarity: 'silver', icon: 'scale', qty: '×4' },
      { name: '弱点洞察 · Lv.9', rarity: 'silver', icon: 'sigil', qty: '徽印' },
    ],
  },
  {
    id: 'gold', rarity: 'gold', label: '金宝箱', en: 'GILDED COFFER',
    items: [
      { name: '天渊龙核心', rarity: 'gold', icon: 'core', qty: '×1' },
      { name: '炎龙暴击 · Lv.15', rarity: 'gold', icon: 'sigil', qty: '稀有徽印' },
    ],
  },
];

export const BOSS_DEMO = {
  name: '焰冠龙 伊格瑞斯',
  title: '熔炉之巅的支配者',
  level: 75,
  element: 'fire',
  weakness: 'water',
  layers: 4,
};
