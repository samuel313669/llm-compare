// 全局配置：布局坐标、调色板、时间线常量
// 坐标系：底座 x∈[-10,10], z∈[-10,10], 水面 y=0, 码头面 y=1.7, 底座底 y=-3

export const BASE = {
  minX: -10, maxX: 10, minZ: -10, maxZ: 10,
  bottomY: -3.0, seabedY: -2.68, waterY: 0, pierTop: 1.7,
};

export const LAYOUT = {
  // L 形码头：前景宽阔的横向堤岸 + 左侧向后延伸的码头臂
  frontPier: { x0: -10, x1: 10, z0: 5.0, z1: 10.0 },
  armPier: { x0: -10, x1: -5.0, z0: -4.2, z1: 5.0 },
  breakwater: { x0: -8.6, x1: -6.4, z0: -9.1, z1: -4.2, top: 1.12 },
  lighthouse: { x: -7.5, z: -8.15 },
  hill: { cx: 8.7, cz: -8.5, rx: 4.3, rz: 3.9, h: 2.7 },
  boats: [
    { id: 'A', x: -3.35, z: 2.55, len: 4.1, beam: 1.55, type: 'open' },
    { id: 'B', x: -0.95, z: 2.5, len: 4.5, beam: 1.66, type: 'cruiser' },
    { id: 'C', x: 1.45, z: 2.5, len: 4.6, beam: 1.7, type: 'trawler' },
    { id: 'D', x: 3.85, z: 2.55, len: 5.0, beam: 1.82, type: 'hero' },
  ],
  steps: { x0: 5.15, x1: 6.55, zTop: 5.0, zBot: 3.85, n: 4, yBot: 0.14 },
  platform: { x0: 6.8, x1: 8.3, z0: 3.9, z1: 5.0, top: 0.92 },
  slipway: { x0: 8.4, x1: 10.0, zTop: 5.0, zBot: 3.0, yBot: 0.02 },
  warehouse: { x0: -9.92, x1: -6.3, z0: -0.35, z1: 3.75, h: 2.95 },
  waiting: { x0: -9.92, x1: -6.62, z0: -4.02, z1: -0.95, h: 2.35 },
  dinghy: { x: 9.05, z: 4.05 },
  distantBreakwater: { x0: -4.4, x1: 2.4, z: -9.5, top: 0.42 },
  // 水下 / 水面物件参考位置
  lamps: [
    { x: 6.95, z: 5.62, h: 3.15 },   // 台阶旁灯柱
    { x: -4.72, z: 6.2, h: 3.25 },   // 转角灯柱
    { x: 4.95, z: 9.35, h: 3.25 },   // 前景灯柱
    { x: -5.55, z: -3.65, h: 2.9 },  // 防波堤连接处灯柱
  ],
  bollards: [
    { x: -4.55, z: 5.42 }, { x: -2.2, z: 5.42 }, { x: 0.2, z: 5.42 },
    { x: 2.65, z: 5.42 }, { x: 4.95, z: 5.42 },   // 4 号泊位外舷，海鸥主角
    { x: -5.32, z: -2.9 }, { x: -5.32, z: -0.3 }, { x: -5.32, z: 2.3 },
  ],
};

// 调色板（sRGB）
export const PAL = {
  skyTop: '#aee0ec', skyHorizon: '#eefaf4', sunGlow: '#fff3d0', cloud: '#ffffff',
  fog: '#e3f5f1',
  water: '#49c2bd', waterDeep: '#1c7f95', waterLight: '#9be8de', waterWhite: '#f4fcf6',
  concrete: '#d9dedb', concreteLight: '#eef1ec', concreteDark: '#a7b8b6',
  concreteWet: '#b9c8c5',
  line: '#1d3a44',
  rust: '#b56a3e', rustDark: '#8a4a2c',
  wood: '#b98f62', woodDark: '#7d5a3b',
  white: '#f7f7f0', cream: '#f5eedb',
  teal: '#3fa8a4', navy: '#274c63',
  yellow: '#f6c93b', yellowWarm: '#ffd95a', orange: '#ef7f3f', red: '#d94b3f',
  brass: '#d9ad5c', gold: '#ffe6a3',
  leaf: '#4fa86f', leafDark: '#2f7f5e', leafLight: '#86cf86',
  glass: '#d6f4f6', iron: '#2c3338', tire: '#34404a',
};

// 渲染层：0 不透明主体（描边/反射/主视图）；1 半透明装饰（主视图+倒影，不参与描边法线）；2 仅主视图（雨、粒子、水面、水洼、光晕等）
export const LAYER_MAIN_ONLY = 2;
export const LAYER_DECOR = 1;

// 时间线（秒）：tour 导览与实时模式共用同一套确定性调度
export const TIMELINE = {
  GUST_START: 7.5,       // 阵风周期起点，之后每 18s 一次
  GUST_PERIOD: 18.0,
  GUST_DURATION: 6.6,
  GUST_TRAVEL_ORIGIN: [-9.5, 0, -9.5],
  GUST_DIR: [0.74, 0.0, 0.673], // 从海上(后左)吹向前右
  GUST_SPEED: 8.5,
  RAIN_PERIOD: 24.0,
  RAIN_LULL_CENTER: 22.4, // 雨势转弱中心（周期 24s）
  CLOUD_EVENT: { start: 51.4, peak: 53.4, end: 55.6, period: 48.0 },
  BOAT_D_DEPART: 52.2,   // 最外侧渔船解缆出港时刻
  BOAT_D_CYCLE: 80.0,
  TOUR_DURATION: 60.0,
};

export const SUN_DIR = [0.528, 0.776, 0.363];