// 全作统一的色彩与材质表：暖象牙主甲、深海军蓝内构、琥珀金能源、青色护盾/界面
// 调色板索引直接存入 VoxelGrid，网格化时展开为顶点属性

function hex(h) {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

const RAW = [
  null,
  // 1..9 舰体结构
  { name: 'HULL_LIGHT', c: '#c9c4b4', e: 0, m: 0 },      // 1 暖象牙主甲
  { name: 'HULL_MID', c: '#9d9b92', e: 0, m: 0 },        // 2 中灰甲
  { name: 'HULL_WARM', c: '#b3a288', e: 0, m: 0 },       // 3 暖砂甲
  { name: 'HULL_SLATE', c: '#657a93', e: 0, m: 0 },      // 4 青灰副甲
  { name: 'DEEP_DARK', c: '#1b2434', e: 0, m: 0 },       // 5 深蓝黑构架
  { name: 'TRENCH', c: '#090d16', e: 0, m: 0 },          // 6 深槽
  { name: 'GOLD_TRIM', c: '#c99b5b', e: 0, m: 1 },       // 7 金属金边
  { name: 'METAL_PALE', c: '#d9dee3', e: 0, m: 1 },      // 8 浅亮金属
  { name: 'METAL_DARK', c: '#3d4756', e: 0, m: 1 },      // 9 深金属
  // 10..17 发光与透明
  { name: 'EMIT_AMBER', c: '#ff9a3a', e: 0.95, m: 0 },   // 10 琥珀金发光
  { name: 'EMIT_HOT', c: '#ffd9a2', e: 1.0, m: 0 },      // 11 高亮暖白
  { name: 'EMIT_ORANGE', c: '#ff641e', e: 0.95, m: 0 },  // 12 橙红发光
  { name: 'EMIT_CYAN', c: '#62e3ff', e: 0.88, m: 0 },    // 13 青色发光
  { name: 'EMIT_TEAL', c: '#1c8fa8', e: 0.55, m: 0 },    // 14 暗青发光
  { name: 'EMIT_WHITE', c: '#fff4dc', e: 1.0, m: 0 },    // 15 暖白发光
  { name: 'EMIT_DIM_AMBER', c: '#b85a20', e: 0.42, m: 0 }, // 16 暗琥珀
  { name: 'GLASS_CYAN', c: '#5ec8e0', e: 0.25, m: 3 },   // 17 透明青
  { name: 'GLASS_AMBER', c: '#ffb057', e: 0.5, m: 3 },   // 18 透明琥珀
  // 19..25 陨石
  { name: 'ROCK_DARK', c: '#38332f', e: 0, m: 2 },       // 19
  { name: 'ROCK_MID', c: '#655d55', e: 0, m: 2 },        // 20
  { name: 'ROCK_LIGHT', c: '#93877a', e: 0, m: 2 },      // 21
  { name: 'ROCK_BAND', c: '#7b6f62', e: 0, m: 2 },       // 22
  { name: 'ROCK_DEEP', c: '#26221f', e: 0, m: 2 },       // 23
  { name: 'ROCK_HOT', c: '#ff8430', e: 0.9, m: 2 },      // 24 裂面灼热
  { name: 'ROCK_MINERAL', c: '#3f8fa5', e: 0.35, m: 2 }, // 25 矿脉
  // 26..40 舰内
  { name: 'INT_FLOOR', c: '#3b4554', e: 0, m: 0 },       // 26
  { name: 'INT_PANEL', c: '#728090', e: 0, m: 0 },       // 27
  { name: 'INT_DARK', c: '#17202b', e: 0, m: 0 },        // 28
  { name: 'INT_LIGHT', c: '#b1b9c0', e: 0, m: 0 },       // 29
  { name: 'INT_FLOOR_DARK', c: '#222b39', e: 0, m: 0 },  // 30
  { name: 'INT_TRIM', c: '#a38252', e: 0, m: 1 },        // 31
  { name: 'EMIT_BLUE', c: '#3192ff', e: 0.85, m: 0 },    // 32
  { name: 'EMIT_MINT', c: '#8fffe0', e: 0.8, m: 0 },     // 33
  { name: 'HULL_DARKER', c: '#4b5768', e: 0, m: 0 },     // 34
  { name: 'PANEL_B', c: '#8a8f96', e: 0, m: 0 },         // 35
  { name: 'PANEL_C', c: '#aaa395', e: 0, m: 0 },         // 36
  { name: 'GLOW_SOFT_AMBER', c: '#ffb36b', e: 0.6, m: 0 }, // 37
  { name: 'INT_WALL2', c: '#4c5868', e: 0, m: 0 },       // 38
  { name: 'INT_GLASS', c: '#6bd6ea', e: 0.4, m: 3 },     // 39
];

export const P = {};
export const PAL = [null];
for (let i = 1; i < RAW.length; i++) {
  const r = RAW[i];
  P[r.name] = i;
  const rgb = hex(r.c);
  PAL[i] = {
    idx: i,
    name: r.name,
    rgb,
    emit: r.e,
    mat: r.m,
    colByte: [rgb[0], rgb[1], rgb[2], Math.min(255, Math.round(r.e * 255))],
  };
}

export function paletteColor(idx) {
  return PAL[idx];
}

// 发光色（供非体素光效用，返回线性 0..1 附近的 RGB）
export const C = {
  amber: [1.0, 0.52, 0.18],
  hot: [1.0, 0.82, 0.55],
  orange: [1.0, 0.32, 0.08],
  cyan: [0.3, 0.82, 1.0],
  teal: [0.08, 0.5, 0.65],
  white: [1.0, 0.94, 0.82],
  rocket: [0.95, 0.75, 0.55],
  shield: [0.28, 0.82, 1.0],
  shieldSoft: [0.12, 0.48, 0.78],
  smoke: [0.35, 0.27, 0.22],
  blue: [0.2, 0.5, 1.0],
  red: [1.0, 0.2, 0.08],
  greenMint: [0.45, 1.0, 0.82],
};