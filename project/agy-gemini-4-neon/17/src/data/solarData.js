/**
 * 3D 太阳系全景交互探索器 — 天文数据与轨道数学模型
 *
 * 所有尺度均经过艺术化与空间可读性平衡设计，确保全景视角的层次感，
 * 同时保留行星相对次序、公转速率递减、自转方向、黄赤交角、椭圆离心率
 * 与轨道倾角等核心天文特征。
 */

export const SIMULATION_CONFIG = {
  overviewCameraPos: [0, 96, 196],
  overviewTarget: [0, 0, 0],
  asteroidBelt: {
    count: 2200,
    innerRadius: 56,
    outerRadius: 72,
    verticalSpread: 2.8,
    baseSpeed: 0.055,
  },
  starfield: {
    count: 5500,
    minRadius: 760,
    maxRadius: 1550,
  },
  earthDaysPerRealSecond: 18,
  minSpeed: -10,
  maxSpeed: 10,
  defaultSpeed: 1,
};

export const CELESTIAL_BODIES = [
  {
    id: 'sun',
    parentId: null,
    nameZh: '太阳',
    nameEn: 'Sun',
    category: '恒星 · G2V 黄矮星',
    accentColor: '#ff9d2e',
    orbitColor: '#ff9d2e',
    radius: 11.5,
    orbitRadius: 0,
    eccentricity: 0,
    orbitInclination: 0,
    orbitSpeed: 0,
    rotationSpeed: 0.08,
    axialTilt: 7.25,
    initialAngle: 0,
    focusDistance: 36,
    focusElevation: 0.28,
    hitRadius: 12.5,
    stats: {
      diameter: '1,392,700 km',
      distanceFromSun: '0 km (太阳系中心)',
      orbitalPeriod: '约 2.3 亿年 (绕银心)',
      surfaceTemp: '约 5,500 °C (核心 1,500 万 °C)',
      rotationPeriod: '25.4 地球日 (赤道)',
      axialTilt: '7.25°',
    },
    description:
      '太阳是太阳系中心的 G2V 型黄矮星，集中了全太阳系约 99.86% 的质量，以持续的氢核聚变释放光热，维系着八大行星的运行与地球生命。',
    funFact:
      '太阳每秒将约 6 亿吨氢聚变为氦；核心诞生的光子平均需要穿行十余万年才能抵达太阳表面，随后仅需 8 分 20 秒便能跨越太空照耀地球。',
  },
  {
    id: 'mercury',
    parentId: null,
    nameZh: '水星',
    nameEn: 'Mercury',
    category: '类地行星',
    accentColor: '#b8b2a6',
    orbitColor: '#8e887f',
    radius: 1.35,
    orbitRadius: 20,
    eccentricity: 0.06,
    orbitInclination: 2.8,
    orbitSpeed: 0.58,
    rotationSpeed: 0.06,
    axialTilt: 0.03,
    initialAngle: 3.35,
    focusDistance: 6.5,
    focusElevation: 0.3,
    hitRadius: 2.7,
    stats: {
      diameter: '4,879 km',
      distanceFromSun: '5,791 万 km (0.39 AU)',
      orbitalPeriod: '87.97 地球日',
      surfaceTemp: '-180 ~ 430 °C',
      rotationPeriod: '58.65 地球日',
      axialTilt: '0.03°',
    },
    description:
      '距离太阳最近、体积最小的类地行星，表面布满古老撞击坑且几乎没有大气保温，昼夜温差超过 600 摄氏度。',
    funFact:
      '由于水星存在独特的 3:2 自转轨道共振，水星上的一“太阳日”（日出到下一次日出）长达 176 个地球日，正好等于水星公转整整两“年”的时间。',
  },
  {
    id: 'venus',
    parentId: null,
    nameZh: '金星',
    nameEn: 'Venus',
    category: '类地行星',
    accentColor: '#e8c47a',
    orbitColor: '#c9a769',
    radius: 2.1,
    orbitRadius: 28,
    eccentricity: 0.008,
    orbitInclination: 1.5,
    orbitSpeed: 0.36,
    rotationSpeed: -0.03,
    axialTilt: 177.4,
    initialAngle: 0.55,
    focusDistance: 8.5,
    focusElevation: 0.3,
    hitRadius: 3.2,
    stats: {
      diameter: '12,104 km',
      distanceFromSun: '1.082 亿 km (0.72 AU)',
      orbitalPeriod: '224.7 地球日',
      surfaceTemp: '平均 465 °C',
      rotationPeriod: '243.0 地球日 (逆向自转)',
      axialTilt: '177.4°',
    },
    description:
      '尺寸与质量最接近地球的“姊妹星”，却被浓密的二氧化碳与硫酸云层紧紧锁住热量，成为太阳系表面最炽热的行星。',
    funFact:
      '金星是八大行星中自转最慢且呈逆向自转的星球——在金星上太阳从西边升起，而且它自转一周（243 地球日）比绕太阳公转一周（225 地球日）还要漫长。',
  },
  {
    id: 'earth',
    parentId: null,
    nameZh: '地球',
    nameEn: 'Earth',
    category: '类地行星',
    accentColor: '#4da6ff',
    orbitColor: '#4688d6',
    radius: 2.35,
    orbitRadius: 37,
    eccentricity: 0.017,
    orbitInclination: 0.0,
    orbitSpeed: 0.25,
    rotationSpeed: 0.55,
    axialTilt: 23.44,
    initialAngle: 1.38,
    focusDistance: 10.2,
    focusElevation: 0.31,
    hitRadius: 3.4,
    hasAtmosphere: true,
    hasClouds: true,
    atmosphereColor: '#4fa8ff',
    stats: {
      diameter: '12,742 km',
      distanceFromSun: '1.496 亿 km (1.00 AU)',
      orbitalPeriod: '365.25 地球日',
      surfaceTemp: '平均 15 °C (-89 ~ 56 °C)',
      rotationPeriod: '23 小时 56 分',
      axialTilt: '23.44°',
    },
    description:
      '运行于太阳系宜居带内的蔚蓝星球，拥有广袤液态海洋、富氮氧大气层与全球磁场，是人类已知宇宙中唯一孕育生命的家园。',
    funFact:
      '地球 23.44° 的黄赤交角带来了四季流转，而大型天然卫星月球的引力就像一枚巨型陀螺仪，数十亿年来始终稳稳锚定着地球自转轴的倾角。',
  },
  {
    id: 'moon',
    parentId: 'earth',
    nameZh: '月球',
    nameEn: 'Moon',
    category: '天然卫星',
    accentColor: '#cbd5e1',
    orbitColor: '#94a3b8',
    radius: 0.64,
    orbitRadius: 4.8,
    eccentricity: 0.03,
    orbitInclination: 5.1,
    orbitSpeed: 1.9,
    rotationSpeed: 1.9,
    axialTilt: 6.68,
    initialAngle: 0.52,
    focusDistance: 4.0,
    focusElevation: 0.29,
    hitRadius: 1.5,
    stats: {
      diameter: '3,474 km',
      distanceFromSun: '距地球约 38.44 万 km',
      orbitalPeriod: '27.32 地球日 (绕地球)',
      surfaceTemp: '-173 ~ 127 °C',
      rotationPeriod: '27.32 地球日 (潮汐锁定)',
      axialTilt: '6.68°',
    },
    description:
      '地球唯一的天然卫星，表面点缀着幽暗的玄武岩月海与明亮的古老撞击高地，以温柔而持久的引力驱动着地球海洋的潮汐涨落。',
    funFact:
      '因为潮汐锁定，月球永远只以同一面朝向地球；同时在潮汐角动量交换的作用下，月球正以每年约 3.8 厘米的速度缓缓远离地球。',
  },
  {
    id: 'mars',
    parentId: null,
    nameZh: '火星',
    nameEn: 'Mars',
    category: '类地行星',
    accentColor: '#e06b42',
    orbitColor: '#c26242',
    radius: 1.75,
    orbitRadius: 48,
    eccentricity: 0.055,
    orbitInclination: 1.85,
    orbitSpeed: 0.175,
    rotationSpeed: 0.52,
    axialTilt: 25.19,
    initialAngle: 2.58,
    focusDistance: 7.8,
    focusElevation: 0.31,
    hitRadius: 3.0,
    stats: {
      diameter: '6,779 km',
      distanceFromSun: '2.279 亿 km (1.52 AU)',
      orbitalPeriod: '686.98 地球日',
      surfaceTemp: '平均 -63 °C (-140 ~ 20 °C)',
      rotationPeriod: '24 小时 37 分',
      axialTilt: '25.19°',
    },
    description:
      '因地表富含氧化铁微尘而呈现锈红色的沙漠行星，坐拥太阳系最高火山与最深峡谷，干涸的古老河道诉说着昔日液态水的痕迹。',
    funFact:
      '火星上的奥林匹斯山高达约 21.9 公里，几乎是珠穆朗玛峰的 2.5 倍；此外，受细小尘埃散射影响，火星上的日落并非暖橙色，而是幽静迷人的冷蓝色。',
  },
  {
    id: 'jupiter',
    parentId: null,
    nameZh: '木星',
    nameEn: 'Jupiter',
    category: '气态巨行星',
    accentColor: '#d99b66',
    orbitColor: '#b8885c',
    radius: 6.2,
    orbitRadius: 85,
    eccentricity: 0.032,
    orbitInclination: 1.1,
    orbitSpeed: 0.095,
    rotationSpeed: 1.15,
    axialTilt: 3.13,
    initialAngle: 0.36,
    focusDistance: 21,
    focusElevation: 0.29,
    hitRadius: 7.0,
    stats: {
      diameter: '139,820 km',
      distanceFromSun: '7.785 亿 km (5.20 AU)',
      orbitalPeriod: '11.86 地球年',
      surfaceTemp: '云顶约 -110 °C',
      rotationPeriod: '9 小时 55 分',
      axialTilt: '3.13°',
    },
    description:
      '太阳系体积与质量之王，质量超过其余七大行星总和的 2.5 倍，高速旋转的氨晶云带与标志性大红斑交织出壮丽的流体画卷。',
    funFact:
      '木星不到 10 小时便自转一周，是八大行星中自转最快的一颗，强大离心力使其明显呈扁球形；它南半球的大红斑反气旋风暴已持续肆虐至少三百余年。',
  },
  {
    id: 'saturn',
    parentId: null,
    nameZh: '土星',
    nameEn: 'Saturn',
    category: '气态巨行星',
    accentColor: '#e9cf8b',
    orbitColor: '#c9b179',
    radius: 5.2,
    orbitRadius: 114,
    eccentricity: 0.038,
    orbitInclination: 2.0,
    orbitSpeed: 0.064,
    rotationSpeed: 1.05,
    axialTilt: 26.73,
    initialAngle: 3.55,
    focusDistance: 24,
    focusElevation: 0.36,
    hitRadius: 7.2,
    ring: {
      innerRadius: 6.8,
      outerRadius: 13.2,
      opacity: 0.94,
    },
    stats: {
      diameter: '116,460 km',
      distanceFromSun: '14.34 亿 km (9.58 AU)',
      orbitalPeriod: '29.45 地球年',
      surfaceTemp: '云顶约 -140 °C',
      rotationPeriod: '10 小时 33 分',
      axialTilt: '26.73°',
    },
    description:
      '以璀璨宏伟的水冰光环惊艳宇宙的气态巨行星，淡金丝绸般的大气层下藏着奇异的北极六边形急流与丰富的卫星家族。',
    funFact:
      '土星平均密度仅约 0.687 g/cm³，比水还轻，是太阳系唯一一颗若置于假想巨型海洋中会漂浮起来的行星；而它宽达 28 万公里的主环，平均厚度却仅有十几米。',
  },
  {
    id: 'uranus',
    parentId: null,
    nameZh: '天王星',
    nameEn: 'Uranus',
    category: '冰巨星',
    accentColor: '#7de3f4',
    orbitColor: '#5cb8cc',
    radius: 3.4,
    orbitRadius: 142,
    eccentricity: 0.03,
    orbitInclination: 0.8,
    orbitSpeed: 0.042,
    rotationSpeed: -0.72,
    axialTilt: 97.77,
    initialAngle: 5.38,
    focusDistance: 13.5,
    focusElevation: 0.34,
    hitRadius: 4.5,
    ring: {
      innerRadius: 4.5,
      outerRadius: 6.3,
      opacity: 0.44,
    },
    stats: {
      diameter: '50,724 km',
      distanceFromSun: '28.71 亿 km (19.20 AU)',
      orbitalPeriod: '84.02 地球年',
      surfaceTemp: '云顶约 -195 °C',
      rotationPeriod: '17 小时 14 分 (逆向自转)',
      axialTilt: '97.77°',
    },
    description:
      '披着清冷青蓝色甲烷雾霭的远日冰巨星，内部由高压水、氨和甲烷构成的“冰幔”主导，周身环绕着纤细幽暗的星环。',
    funFact:
      '天王星自转轴倾角高达 97.77°，几乎完全“躺倒”在公转轨道平面上滚动前行，这使得它的南北两极各自会经历长达 42 年的极昼与 42 年的极夜。',
  },
  {
    id: 'neptune',
    parentId: null,
    nameZh: '海王星',
    nameEn: 'Neptune',
    category: '冰巨星',
    accentColor: '#4c7dff',
    orbitColor: '#4a6fd4',
    radius: 3.3,
    orbitRadius: 168,
    eccentricity: 0.01,
    orbitInclination: 1.6,
    orbitSpeed: 0.028,
    rotationSpeed: 0.78,
    axialTilt: 28.32,
    initialAngle: 4.18,
    focusDistance: 13.2,
    focusElevation: 0.32,
    hitRadius: 4.4,
    ring: {
      innerRadius: 4.3,
      outerRadius: 5.7,
      opacity: 0.3,
    },
    stats: {
      diameter: '49,244 km',
      distanceFromSun: '44.95 亿 km (30.05 AU)',
      orbitalPeriod: '164.8 地球年',
      surfaceTemp: '云顶约 -200 °C',
      rotationPeriod: '16 小时 6 分',
      axialTilt: '28.32°',
    },
    description:
      '太阳系最外层的深蓝色冰巨星，也是人类历史上第一颗先通过数学引力摄动推算出位置、随后由望远镜精确捕获的行星。',
    funFact:
      '虽然海王星接收到的太阳光强仅为地球的约九百分之一，但源自内部的热能仍驱动着全太阳系最猛烈的超音速风暴，赤道风速最高可达每小时 2,100 公里。',
  },
];

const BODY_BY_ID = new Map(CELESTIAL_BODIES.map((body) => [body.id, body]));

/**
 * 根据天体唯一 ID 获取对应的配置对象。
 * @param {string} id
 * @returns {object | undefined}
 */
export function getBodyById(id) {
  return BODY_BY_ID.get(id);
}

/**
 * 返回所有一级天体（太阳及八大行星，不包含卫星）。
 * @returns {Array<object>}
 */
export function getPrimaryBodies() {
  return CELESTIAL_BODIES.filter((body) => !body.parentId);
}

/**
 * 计算天体在局部轨道坐标系（相对于父天体，如太阳或地球）中的三维椭圆位置。
 * 半长轴 a = orbitRadius，离心率 e = eccentricity，半短轴 b = a * sqrt(1 - e^2)，
 * 焦距偏移 c = a * e，轨道倾角 incRad = orbitInclination * PI / 180。
 *
 * @param {object} body
 * @param {number} angle 轨道角度（弧度）
 * @returns {{ x: number, y: number, z: number }}
 */
export function computeEllipticalOrbitPoint(body, angle) {
  const a = body && body.orbitRadius ? body.orbitRadius : 0;
  if (a === 0) {
    return { x: 0, y: 0, z: 0 };
  }

  const e = body.eccentricity || 0;
  const b = a * Math.sqrt(1 - e * e);
  const c = a * e;
  const incRad = ((body.orbitInclination || 0) * Math.PI) / 180;

  const localX = a * Math.cos(angle) - c;
  const localZ = b * Math.sin(angle);

  const x = localX;
  const y = localZ * Math.sin(incRad);
  const z = localZ * Math.cos(incRad);

  return { x, y, z };
}

/**
 * 采样完整闭合椭圆轨道点集（0 到 2π，包含闭合终点），
 * 复用 computeEllipticalOrbitPoint 以确保渲染轨道线与天体实时轨迹 100% 严丝合缝。
 *
 * @param {object} body
 * @param {number} [segments=192]
 * @returns {Array<{ x: number, y: number, z: number }>}
 */
export function sampleOrbitPoints(body, segments = 192) {
  if (!body || !body.orbitRadius) {
    return [];
  }

  const count = Math.max(3, Math.floor(segments));
  const points = new Array(count + 1);
  const twoPi = Math.PI * 2;

  for (let i = 0; i <= count; i += 1) {
    const angle = i === count ? 0 : (i / count) * twoPi;
    points[i] = computeEllipticalOrbitPoint(body, angle);
  }

  return points;
}
