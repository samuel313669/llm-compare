'use strict';

/* ============================================================
 * TerraGlow · 00 核心常量、工具函数、方块 / 物品 / 配方数据
 * ============================================================ */

const VIEW_W = 1280;
const VIEW_H = 720;
const TILE = 32;
const WORLD_W = 180;
const WORLD_H = 96;
const WORLD_SEED = 870123;
const RENDER_SCALE = 2;
const DAY_LENGTH = 180;
const START_TOD = 0.34;
const TAU = Math.PI * 2;
const GRAVITY = 1720;
const PLAYER_W = 20;
const PLAYER_H = 42;
const MAX_HP = 100;
const REACH_TILES = 5.4;
const MAGNET_RADIUS = 108;
const CAM_ANCHOR_Y = 0.42;
const SPAWN_TX = 80;
const CAMP_TX = 77;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const approach = (v, target, delta) => (v < target ? Math.min(v + delta, target) : Math.max(v - delta, target));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const rgb = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const mod = (n, m) => ((n % m) + m) % m;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, y, seed = 0) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = Math.imul(n ^ (n >>> 15), 2246822519);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function noise1(x, seed = 0) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash2(i, 0, seed), hash2(i + 1, 0, seed), u);
}

function noise2(x, y, seed = 0) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
}

function fbm2(x, y, seed = 0, octaves = 3) {
  let value = 0;
  let amp = 0.55;
  let freq = 1;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    value += noise2(x * freq, y * freq, seed + i * 17) * amp;
    total += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return value / total;
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/* ------------------------- 方块定义 ------------------------- */

const T = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  COPPER: 4,
  IRON: 5,
  GOLD: 6,
  CRYSTAL: 7,
  BEDROCK: 8,
  WOOD: 9,
  LEAVES: 10,
  PLANK: 11,
  BRICK: 12,
  WORKBENCH: 13,
  FURNACE: 14,
  TORCH: 15,
};

const TILES = {
  [T.AIR]: { name: '空气', solid: false, hardness: 0, tier: 0, chips: ['#9aa4b4'] },
  [T.GRASS]: { name: '草皮', solid: true, hardness: 0.58, tier: 0, drop: 'dirt', min: 1, max: 1, chips: ['#5aa14a', '#7d5137', '#497f3d'] },
  [T.DIRT]: { name: '泥土', solid: true, hardness: 0.5, tier: 0, drop: 'dirt', min: 1, max: 1, chips: ['#8a5a3c', '#6f472f', '#a07450'] },
  [T.STONE]: { name: '岩石', solid: true, hardness: 1.35, tier: 1, drop: 'stone', min: 1, max: 1, chips: ['#7b8799', '#5c6677', '#9aa6b5'] },
  [T.COPPER]: { name: '铜矿', solid: true, hardness: 1.85, tier: 1, drop: 'copper_ore', min: 1, max: 1, chips: ['#e5824f', '#b65f3a', '#f3aa73'] },
  [T.IRON]: { name: '铁矿', solid: true, hardness: 2.25, tier: 2, drop: 'iron_ore', min: 1, max: 1, chips: ['#cdd7dd', '#8e989f', '#edf3f2'] },
  [T.GOLD]: { name: '金矿', solid: true, hardness: 2.7, tier: 2, drop: 'gold_ore', min: 1, max: 1, chips: ['#f6c647', '#bd8726', '#ffe48b'] },
  [T.CRYSTAL]: { name: '幽蓝水晶', solid: true, hardness: 2.9, tier: 2, drop: 'crystal', min: 1, max: 2, chips: ['#62dcff', '#2b9bcf', '#c3f8ff'] },
  [T.BEDROCK]: { name: '深岩基岩', solid: true, hardness: Infinity, tier: 99, unbreakable: true, chips: ['#2b2c3c', '#171925', '#45435a'] },
  [T.WOOD]: { name: '原木', solid: true, hardness: 0.88, tier: 0, drop: 'wood', min: 2, max: 3, tree: true, chips: ['#865a37', '#5a3922', '#c49260'] },
  [T.LEAVES]: { name: '树叶', solid: false, hardness: 0.12, tier: 0, leaves: true, chips: ['#4e964b', '#76bf61', '#2d6a3d'] },
  [T.PLANK]: { name: '木板', solid: true, hardness: 0.65, tier: 0, drop: 'planks', min: 1, max: 1, chips: ['#d3a064', '#9d6d40', '#e5bb82'] },
  [T.BRICK]: { name: '石砖', solid: true, hardness: 1.45, tier: 0, drop: 'stone_brick', min: 1, max: 1, chips: ['#9ea8b7', '#6f7a8a', '#c1cad6'] },
  [T.WORKBENCH]: { name: '工作台', solid: true, hardness: 0.75, tier: 0, drop: 'workbench', min: 1, max: 1, chips: ['#c18b53', '#80552f', '#e2b076'] },
  [T.FURNACE]: { name: '熔炉', solid: true, hardness: 1.1, tier: 0, drop: 'furnace', min: 1, max: 1, chips: ['#76808d', '#ff9a42', '#4f5864'] },
  [T.TORCH]: { name: '火把', solid: false, hardness: 0.05, tier: 0, drop: 'torch', min: 1, max: 1, chips: ['#ffb24d', '#ffe08a', '#a36434'] },
};

/* ------------------------- 物品定义 ------------------------- */

const ITEMS = {
  torch: { name: '火把', desc: '右键插在背景墙或地面旁，照亮整间洞穴。', place: T.TORCH, color: '#ffb24d', stack: 99 },
  wood: { name: '木头', desc: '砍伐树木获得。合成木板、火把、工作台与工具的基础材料。', color: '#b97843', stack: 99 },
  planks: { name: '木板', desc: '轻便的建筑方块，右键放置。', place: T.PLANK, color: '#d3a064', stack: 99 },
  stone: { name: '石头', desc: '常见建筑石料，可在熔炉中烧制石砖。', place: T.STONE, color: '#8792a4', stack: 99 },
  stone_brick: { name: '石砖', desc: '坚固整齐的建筑方块，右键放置。', place: T.BRICK, color: '#9ea8b7', stack: 99 },
  workbench: { name: '工作台', desc: '放在身边后，解锁工具与武器的合成配方。', place: T.WORKBENCH, color: '#d89652', stack: 99 },
  furnace: { name: '熔炉', desc: '放在身边后，解锁冶炼与治疗药水配方。', place: T.FURNACE, color: '#ff9b52', stack: 99 },
  dirt: { name: '泥土', desc: '松软的泥土方块，右键放置。', place: T.DIRT, color: '#8f5e3c', stack: 99 },
  crystal: { name: '幽蓝水晶', desc: '散发幽蓝微光的珍稀矿石，可炼制治疗药水，也可作为发光方块放置。', place: T.CRYSTAL, color: '#6de2ff', stack: 99 },
  wood_pickaxe: { name: '木镐', desc: '可开采石头与铜矿，挖掘速度 ×1.25。', tool: 'pick', tier: 1, speed: 1.25, color: '#d3a064', stack: 1 },
  copper_pickaxe: { name: '铜镐', desc: '可开采铁矿、金矿与水晶，挖掘速度 ×1.7。', tool: 'pick', tier: 2, speed: 1.7, color: '#e58b5b', stack: 1 },
  iron_pickaxe: { name: '铁镐', desc: '强力挖掘工具，可开采所有矿脉，挖掘速度 ×2.2。', tool: 'pick', tier: 3, speed: 2.2, color: '#ccd6e2', stack: 1 },
  wood_sword: { name: '木剑', desc: '左键挥砍，造成 18 点伤害并击退怪物。', tool: 'sword', dmg: 18, swing: 0.4, color: '#d3a064', stack: 1 },
  gold_sword: { name: '金剑', desc: '左键挥砍，造成 34 点伤害与强力击退。', tool: 'sword', dmg: 34, swing: 0.32, color: '#ffd659', stack: 1 },
  copper_ore: { name: '铜矿石', desc: '在熔炉中冶炼为铜锭。', color: '#e5824f', stack: 99 },
  iron_ore: { name: '铁矿石', desc: '在熔炉中冶炼为铁锭。', color: '#c6d2d9', stack: 99 },
  gold_ore: { name: '金矿石', desc: '在熔炉中冶炼为金锭。', color: '#ffd24c', stack: 99 },
  copper_ingot: { name: '铜锭', desc: '冶炼后的金属锭，可制作铜镐、石砖与治疗药水。', color: '#e78a58', stack: 99 },
  iron_ingot: { name: '铁锭', desc: '制作强力铁镐的金属锭。', color: '#d7e0e8', stack: 99 },
  gold_ingot: { name: '金锭', desc: '制作金剑的贵金属锭。', color: '#ffd65a', stack: 99 },
  healing_potion: { name: '治疗药水', desc: '右键饮用，立即恢复 4 颗红心。', color: '#ff7188', stack: 99, use: 'heal', heal: 40 },
  gel: { name: '荧光凝胶', desc: '史莱姆掉落的黏稠凝胶，可与木头制作荧光火把。', color: '#83d8ff', stack: 99 },
};

const RECIPES = [
  { id: 'planks', out: 'planks', count: 2, needs: { wood: 1 }, station: null },
  { id: 'workbench', out: 'workbench', count: 1, needs: { planks: 4 }, station: null },
  { id: 'torch', out: 'torch', count: 2, needs: { wood: 1, stone: 1 }, station: null },
  { id: 'wood_sword', out: 'wood_sword', count: 1, needs: { planks: 3 }, station: 'workbench' },
  { id: 'wood_pickaxe', out: 'wood_pickaxe', count: 1, needs: { planks: 3, wood: 1 }, station: 'workbench' },
  { id: 'furnace', out: 'furnace', count: 1, needs: { stone: 8 }, station: 'workbench' },
  { id: 'copper_ingot', out: 'copper_ingot', count: 1, needs: { copper_ore: 2 }, station: 'furnace' },
  { id: 'iron_ingot', out: 'iron_ingot', count: 1, needs: { iron_ore: 2 }, station: 'furnace' },
  { id: 'gold_ingot', out: 'gold_ingot', count: 1, needs: { gold_ore: 2 }, station: 'furnace' },
  { id: 'copper_pickaxe', out: 'copper_pickaxe', count: 1, needs: { copper_ingot: 3, planks: 2 }, station: 'workbench' },
  { id: 'iron_pickaxe', out: 'iron_pickaxe', count: 1, needs: { iron_ingot: 4, planks: 2 }, station: 'workbench' },
  { id: 'gold_sword', out: 'gold_sword', count: 1, needs: { gold_ingot: 4, planks: 1 }, station: 'workbench' },
  { id: 'stone_brick', out: 'stone_brick', count: 4, needs: { stone: 2, copper_ingot: 1 }, station: 'furnace' },
  { id: 'healing_potion', out: 'healing_potion', count: 1, needs: { crystal: 2, copper_ingot: 1 }, station: 'furnace' },
  { id: 'glow_torch', out: 'torch', count: 3, needs: { wood: 1, gel: 1 }, station: null },
];

const STATION_LABEL = { workbench: '工作台', furnace: '熔炉' };
const TIER_LABEL = { 0: '徒手', 1: '木镐', 2: '铜镐', 3: '铁镐' };
const HOTBAR_SIZE = 9;
const BACKPACK_SIZE = 27;
const ALL_ITEM_IDS = Object.keys(ITEMS);