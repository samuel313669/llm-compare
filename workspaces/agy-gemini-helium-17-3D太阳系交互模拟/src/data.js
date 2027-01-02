/**
 * 天文与视觉配置数据模型（太阳、八大行星与月球）
 * 所有轨道与视觉参数均经过审美调校，确保内快外慢且全景层次分明。
 */

export const SOLAR_SYSTEM_CONFIG = {
  startYear: 2026,
  daysPerSecondAt1x: 18,
  defaultTimeSpeed: 1,
  minTimeSpeed: -10,
  maxTimeSpeed: 10,
  asteroidBelt: {
    innerRadius: 31.5,
    outerRadius: 37.8,
    count: 1900,
    verticalSpread: 2.3,
    angularSpeed: 0.055,
  },
  starfield: {
    count: 4800,
    minRadius: 230,
    maxRadius: 520,
  },
  overviewCamera: {
    position: { x: 0, y: 74, z: 152 },
    target: { x: 0, y: -4, z: 0 },
  },
  controls: {
    minDistance: 2.2,
    maxDistance: 280,
    dampingFactor: 0.065,
  },
};

export const CELESTIAL_BODIES = [
  {
    id: 'sun',
    nameZh: '太阳',
    nameEn: 'Sun',
    category: 'G2V 黄矮星',
    parentId: null,
    color: '#ffae34',
    accentColor: '#ff7a18',
    navOrder: 0,
    visual: {
      radius: 8.6,
      orbitRadius: 0,
      eccentricity: 0,
      orbitInclinationDeg: 0,
      axialTiltDeg: 7.25,
      orbitSpeed: 0,
      rotationSpeed: 0.08,
      initialAngle: 0,
      hitRadiusMultiplier: 1.15,
      focusDistanceMultiplier: 3.8,
      focusElevationDeg: 18,
      labelOffsetY: 11.2,
    },
    facts: {
      diameter: '1,392,700 km（约地球 109 倍）',
      distanceFromSun: '0 km（太阳系引力中心）',
      orbitalPeriod: '约 2.3 亿年（绕银心）',
      rotationPeriod: '约 25.4 天（赤道）',
      temperature: '光球 5,500 °C / 核心 1,500 万 °C',
      moons: '主宰 8 颗行星',
    },
    summary:
      '太阳占据了整个太阳系总质量的 99.86%，是一颗由炽热等离子体构成的巨大火球，通过核心核聚变不断向宇宙释放光与热，维系着地球生命。',
    funFacts: [
      '阳光从太阳表面出发，大约需要 8 分 20 秒才能抵达地球。',
      '太阳每秒钟将约 6 亿吨氢转化为氦，释放的能量相当于数十亿颗氢弹。',
      '尽管看似静止，太阳正携带着整个太阳系以每秒约 220 公里的速度飞奔在银河系中。',
    ],
  },
  {
    id: 'mercury',
    nameZh: '水星',
    nameEn: 'Mercury',
    category: '类地行星',
    parentId: 'sun',
    color: '#b4afa7',
    accentColor: '#d0cbc2',
    navOrder: 1,
    visual: {
      radius: 1.15,
      orbitRadius: 14.5,
      eccentricity: 0.085,
      orbitInclinationDeg: 3.4,
      axialTiltDeg: 0.03,
      orbitSpeed: 0.88,
      rotationSpeed: 0.16,
      initialAngle: -2.05,
      hitRadiusMultiplier: 2.2,
      focusDistanceMultiplier: 4.5,
      focusElevationDeg: 20,
      labelOffsetY: 2.2,
    },
    facts: {
      diameter: '4,879 km',
      distanceFromSun: '0.39 AU（约 5,790 万 km）',
      orbitalPeriod: '88 地球日',
      rotationPeriod: '58.6 地球日',
      temperature: '-180 °C 至 430 °C',
      moons: '0 颗',
    },
    summary:
      '太阳系最小且最靠近太阳的行星，地表布满古老的陨石坑与幽深盆地，几乎没有大气层保护，昼夜温差惊人。',
    funFacts: [
      '由于自转与公转呈 3:2 共振，水星上的一个太阳日长达 176 地球日，竟然是水星年的整整两倍。',
      '虽然离太阳最近，但水星并不是最热的行星，极地永久阴影坑中甚至藏有水冰。',
      '水星拥有比例极大的铁质核心，核心半径占整颗行星半径的约 85%。',
    ],
  },
  {
    id: 'venus',
    nameZh: '金星',
    nameEn: 'Venus',
    category: '类地行星',
    parentId: 'sun',
    color: '#e8c98a',
    accentColor: '#f5d99d',
    navOrder: 2,
    visual: {
      radius: 1.85,
      orbitRadius: 19.6,
      eccentricity: 0.015,
      orbitInclinationDeg: 1.9,
      axialTiltDeg: 177.4,
      orbitSpeed: 0.56,
      rotationSpeed: -0.075,
      initialAngle: 2.35,
      atmosphereGlow: { color: '#f2cb79', intensity: 0.55, power: 3.4 },
      hitRadiusMultiplier: 1.7,
      focusDistanceMultiplier: 4.2,
      focusElevationDeg: 18,
      labelOffsetY: 3.0,
    },
    facts: {
      diameter: '12,104 km',
      distanceFromSun: '0.72 AU（约 1.08 亿 km）',
      orbitalPeriod: '225 地球日',
      rotationPeriod: '243 地球日（逆向自转）',
      temperature: '平均约 465 °C',
      moons: '0 颗',
    },
    summary:
      '被浓厚硫酸云层与二氧化碳大气包裹的“姐妹行星”，强烈的温室效应使其成为太阳系中最炽热的行星，在夜空中仅次于月亮明亮。',
    funFacts: [
      '金星是唯一逆向自转的大行星——如果在金星表面能拨开云雾，太阳会从西边升起、东边落下。',
      '金星自转一周需要 243 天，比它绕太阳公转一周（225 天）还要长！',
      '金星地表气压是地球海平面的 92 倍，相当于潜入地球海洋约 900 米深处。',
    ],
  },
  {
    id: 'earth',
    nameZh: '地球',
    nameEn: 'Earth',
    category: '类地行星',
    parentId: 'sun',
    color: '#4ea8ff',
    accentColor: '#38bdf8',
    navOrder: 3,
    visual: {
      radius: 2.05,
      orbitRadius: 24.8,
      eccentricity: 0.022,
      orbitInclinationDeg: 0.0,
      axialTiltDeg: 23.44,
      orbitSpeed: 0.42,
      rotationSpeed: 0.72,
      initialAngle: 0.62,
      hasClouds: true,
      atmosphereGlow: { color: '#53b8ff', intensity: 0.95, power: 2.8 },
      hitRadiusMultiplier: 1.65,
      focusDistanceMultiplier: 5.0,
      focusElevationDeg: 18,
      labelOffsetY: 3.3,
    },
    facts: {
      diameter: '12,742 km',
      distanceFromSun: '1.00 AU（约 1.50 亿 km）',
      orbitalPeriod: '365.25 天',
      rotationPeriod: '23 小时 56 分',
      temperature: '平均约 15 °C',
      moons: '1 颗（月球）',
    },
    summary:
      '蔚蓝的海洋星球，目前宇宙中已知唯一孕育生命的天体。恰好处于宜居带内，拥有液态水、磁场与保护生命的富氧大气层。',
    funFacts: [
      '地球自转轴倾角约为 23.44°，这正是地球形成四季轮回的根本原因。',
      '地球表面约 71% 被液态水覆盖，从太空中望去宛如一颗悬浮在深空的蓝宝石。',
      '地球并非完美球体，受自转离心力影响，赤道直径比两极直径长约 43 公里。',
    ],
  },
  {
    id: 'moon',
    nameZh: '月球',
    nameEn: 'Moon',
    category: '天然卫星',
    parentId: 'earth',
    color: '#cfd4dc',
    accentColor: '#e2e8f0',
    navOrder: 4,
    visual: {
      radius: 0.54,
      orbitRadius: 4.0,
      eccentricity: 0.04,
      orbitInclinationDeg: 5.14,
      axialTiltDeg: 6.68,
      orbitSpeed: 1.95,
      rotationSpeed: 1.95,
      initialAngle: 1.15,
      hitRadiusMultiplier: 2.8,
      focusDistanceMultiplier: 5.2,
      focusElevationDeg: 20,
      labelOffsetY: 1.25,
    },
    facts: {
      diameter: '3,474 km',
      distanceFromSun: '约 1.00 AU（距地 38.4 万 km）',
      orbitalPeriod: '27.3 天（绕地球）',
      rotationPeriod: '27.3 天（潮汐锁定）',
      temperature: '-173 °C 至 127 °C',
      moons: '地球唯一天然卫星',
    },
    summary:
      '地球忠实的天然卫星，静默地主宰着地球海洋潮汐，并稳定了地球自转轴的倾角，地表布满撞击坑与古老玄武岩月海。',
    funFacts: [
      '由于潮汐锁定，月球永远以同一面朝向地球，但轻微的天平动让我们能看到约 59% 的月面。',
      '月球正以每年约 3.8 厘米的速度缓慢远离地球，与人类指甲的生长速度差不多。',
      '月海其实没有一滴水，它们是数十亿年前火山喷发后冷却形成的暗色玄武岩平原。',
    ],
  },
  {
    id: 'mars',
    nameZh: '火星',
    nameEn: 'Mars',
    category: '类地行星',
    parentId: 'sun',
    color: '#d96b43',
    accentColor: '#f97316',
    navOrder: 5,
    visual: {
      radius: 1.48,
      orbitRadius: 29.5,
      eccentricity: 0.05,
      orbitInclinationDeg: 1.85,
      axialTiltDeg: 25.19,
      orbitSpeed: 0.3,
      rotationSpeed: 0.68,
      initialAngle: 0.18,
      atmosphereGlow: { color: '#e07a52', intensity: 0.38, power: 3.8 },
      hitRadiusMultiplier: 1.85,
      focusDistanceMultiplier: 4.3,
      focusElevationDeg: 20,
      labelOffsetY: 2.6,
    },
    facts: {
      diameter: '6,779 km',
      distanceFromSun: '1.52 AU（约 2.28 亿 km）',
      orbitalPeriod: '687 地球日',
      rotationPeriod: '24 小时 37 分',
      temperature: '平均约 -63 °C',
      moons: '2 颗（火卫一、火卫二）',
    },
    summary:
      '因地表富含氧化铁尘埃而呈标志性铁锈红色的荒漠世界，拥有太阳系最高的火山与最深长的峡谷，南北两极覆盖水冰与干冰。',
    funFacts: [
      '火星上的奥林匹斯山高达 21.9 公里，几乎是珠穆朗玛峰高度的 2.5 倍！',
      '火星自转周期仅比地球多 37 分钟，一天的长度与人类生物钟惊人地接近。',
      '火星的日落并不是红橙色，而是因细小尘埃散射呈现出梦幻的幽蓝色。',
    ],
  },
  {
    id: 'jupiter',
    nameZh: '木星',
    nameEn: 'Jupiter',
    category: '气态巨行星',
    parentId: 'sun',
    color: '#d9a473',
    accentColor: '#e9b882',
    navOrder: 6,
    visual: {
      radius: 4.9,
      orbitRadius: 46.0,
      eccentricity: 0.032,
      orbitInclinationDeg: 1.3,
      axialTiltDeg: 3.13,
      orbitSpeed: 0.145,
      rotationSpeed: 1.45,
      initialAngle: 2.55,
      atmosphereGlow: { color: '#e4be93', intensity: 0.36, power: 3.4 },
      hitRadiusMultiplier: 1.25,
      focusDistanceMultiplier: 4.4,
      focusElevationDeg: 14,
      labelOffsetY: 6.8,
    },
    facts: {
      diameter: '139,820 km（约地球 11 倍）',
      distanceFromSun: '5.20 AU（约 7.78 亿 km）',
      orbitalPeriod: '11.86 地球年',
      rotationPeriod: '9 小时 55 分（最快）',
      temperature: '云顶约 -110 °C',
      moons: '95 颗（含四颗伽利略卫星）',
    },
    summary:
      '太阳系当之无愧的行星之王，质量是其余所有行星总和的 2.5 倍。绚丽多彩的氨云条纹与肆虐数百年的“大红斑”构成了壮观奇景。',
    funFacts: [
      '标志性的“大红斑”是一场持续至少 350 年的反气旋巨型风暴，大到足以轻松吞下整颗地球。',
      '木星是自转最快的行星，不到 10 小时就能转完一整圈，导致赤道明显隆起。',
      '巨大的体积让木星能容纳超过 1,300 颗地球，其强大的引力还为地球挡下了许多彗星。',
    ],
  },
  {
    id: 'saturn',
    nameZh: '土星',
    nameEn: 'Saturn',
    category: '气态巨行星',
    parentId: 'sun',
    color: '#e5cd98',
    accentColor: '#f3d9a4',
    navOrder: 7,
    visual: {
      radius: 4.05,
      orbitRadius: 62.5,
      eccentricity: 0.036,
      orbitInclinationDeg: 2.49,
      axialTiltDeg: 26.73,
      orbitSpeed: 0.095,
      rotationSpeed: 1.3,
      initialAngle: -0.45,
      atmosphereGlow: { color: '#edd6a1', intensity: 0.34, power: 3.6 },
      ring: {
        innerRadius: 5.25,
        outerRadius: 9.75,
        opacity: 0.94,
        style: 'saturn',
      },
      hitRadiusMultiplier: 1.3,
      focusDistanceMultiplier: 5.9,
      focusElevationDeg: 23,
      labelOffsetY: 6.4,
    },
    facts: {
      diameter: '116,460 km（环宽超 28 万 km）',
      distanceFromSun: '9.58 AU（约 14.3 亿 km）',
      orbitalPeriod: '29.45 地球年',
      rotationPeriod: '10 小时 33 分',
      temperature: '云顶约 -140 °C',
      moons: '146 颗（含土卫六泰坦）',
    },
    summary:
      '被誉为“太阳系珠宝”的优雅巨星，淡金色绸缎般的大气外环绕着由数十亿冰块与岩石碎片组成的壮丽多层光环，其间卡西尼缝清晰可见。',
    funFacts: [
      '土星的平均密度只有 0.687 g/cm³，比水还轻——如果有一个足够大的浴缸，土星真的会浮起来。',
      '土星光环绵延超过 28 万公里，但平均厚度却只有几十米，薄如一张精致的宇宙光盘。',
      '土星北极盘踞着一座直径约 2.9 万公里的神秘六边形急流风暴，结构极其规整。',
    ],
  },
  {
    id: 'uranus',
    nameZh: '天王星',
    nameEn: 'Uranus',
    category: '冰巨星',
    parentId: 'sun',
    color: '#7dd3df',
    accentColor: '#67e8f9',
    navOrder: 8,
    visual: {
      radius: 2.75,
      orbitRadius: 78.5,
      eccentricity: 0.03,
      orbitInclinationDeg: 0.77,
      axialTiltDeg: 97.77,
      orbitSpeed: 0.058,
      rotationSpeed: -0.95,
      initialAngle: 2.15,
      atmosphereGlow: { color: '#7ee7f2', intensity: 0.48, power: 3.0 },
      ring: {
        innerRadius: 3.85,
        outerRadius: 5.2,
        opacity: 0.48,
        style: 'uranus',
      },
      hitRadiusMultiplier: 1.5,
      focusDistanceMultiplier: 4.7,
      focusElevationDeg: 20,
      labelOffsetY: 4.9,
    },
    facts: {
      diameter: '50,724 km',
      distanceFromSun: '19.2 AU（约 28.7 亿 km）',
      orbitalPeriod: '84 地球年',
      rotationPeriod: '17 小时 14 分（躺着自转）',
      temperature: '云顶约 -195 °C',
      moons: '28 颗',
    },
    summary:
      '温润的青蓝色冰巨星，高层甲烷吸收红光赋予它静谧色泽。极端的 97.8° 自转轴倾角使它仿佛“躺”在轨道平面上滚着绕太阳前行。',
    funFacts: [
      '天王星的极区会经历长达 42 个地球年的连续极昼，随后再迎来长达 42 年的漫长极夜。',
      '科学家认为远古时期曾有一颗地球大小的天体猛烈撞击天王星，才将它撞成近乎“侧躺”的姿态。',
      '由于倾角极大，天王星那组暗淡纤细的 13 条光环在太空视角下宛如竖立着环绕球体。',
    ],
  },
  {
    id: 'neptune',
    nameZh: '海王星',
    nameEn: 'Neptune',
    category: '冰巨星',
    parentId: 'sun',
    color: '#4c7dff',
    accentColor: '#60a5fa',
    navOrder: 9,
    visual: {
      radius: 2.65,
      orbitRadius: 93.0,
      eccentricity: 0.015,
      orbitInclinationDeg: 1.77,
      axialTiltDeg: 28.32,
      orbitSpeed: 0.038,
      rotationSpeed: 1.02,
      initialAngle: -2.08,
      atmosphereGlow: { color: '#588bff', intensity: 0.52, power: 3.4 },
      ring: {
        innerRadius: 3.65,
        outerRadius: 4.55,
        opacity: 0.28,
        style: 'neptune',
      },
      hitRadiusMultiplier: 1.5,
      focusDistanceMultiplier: 4.7,
      focusElevationDeg: 20,
      labelOffsetY: 4.5,
    },
    facts: {
      diameter: '49,244 km',
      distanceFromSun: '30.1 AU（约 45.0 亿 km）',
      orbitalPeriod: '164.8 地球年',
      rotationPeriod: '16 小时 6 分',
      temperature: '云顶约 -200 °C',
      moons: '16 颗（含逆行的海卫一）',
    },
    summary:
      '距离太阳最远的深邃钴蓝色冰巨星，也是太阳系风暴最狂暴的世界。高空飘浮着丝缕状甲烷冰晶云，与深邃风暴旋涡相映成辉。',
    funFacts: [
      '海王星是人类历史上第一颗先通过数学计算预测位置、而后才用望远镜发现的行星。',
      '海王星拥有太阳系最强烈的超音速风暴，风速高达每小时 2,100 公里！',
      '自 1846 年被发现以来，海王星直到 2011 年才刚刚完整走完它在人类视野中的第一圈公转。',
    ],
  },
];

export const BODY_MAP = Object.fromEntries(
  CELESTIAL_BODIES.map((body) => [body.id, body])
);

export function getBodyById(id) {
  return BODY_MAP[id] || null;
}

export function getPlanetsOnly() {
  return CELESTIAL_BODIES.filter((body) => body.parentId === 'sun');
}

export function getBodiesByNavOrder() {
  return [...CELESTIAL_BODIES].sort((a, b) => a.navOrder - b.navOrder);
}

/**
 * 统一轨道坐标计算：保证天体运动轨迹与渲染的椭圆轨道线完全重合。
 * 将父天体置于椭圆的一个焦点处（焦距 c = a * e）。
 */
export function computeOrbitPoint(body, angle, out = { x: 0, y: 0, z: 0 }) {
  const { orbitRadius: a, eccentricity: e = 0, orbitInclinationDeg = 0 } = body.visual;
  if (!a) {
    out.x = 0;
    out.y = 0;
    out.z = 0;
    return out;
  }
  const b = a * Math.sqrt(Math.max(0.01, 1 - e * e));
  const c = a * e;
  const inc = (orbitInclinationDeg * Math.PI) / 180;

  const lx = a * Math.cos(angle) - c;
  const lz = b * Math.sin(angle);

  out.x = lx;
  out.y = lz * Math.sin(inc);
  out.z = lz * Math.cos(inc);
  return out;
}
