// Shared constants & frozen module contract for Mini Minecraft (3D Voxel Sandbox)

const WORLD_SIZE_X = 48;
const WORLD_SIZE_Y = 32;
const WORLD_SIZE_Z = 48;
const CHUNK_SIZE = 16;
const SEA_LEVEL = 8;

const PLAYER_RADIUS = 0.3;
const PLAYER_HEIGHT = 1.8;
const PLAYER_EYE_HEIGHT = 1.62;
const WALK_SPEED = 5.4;
const SNEAK_SPEED = 2.6;
const FLY_SPEED = 10.0;
const FLY_VERTICAL_SPEED = 7.2;
const GRAVITY = 28.0;
const JUMP_VELOCITY = 9.0; // apex ~1.44 blocks
const WATER_GRAVITY = 6.5;
const WATER_MAX_FALL = -2.8;
const WATER_SWIM_SPEED = 4.5;
const MAX_FALL_SPEED = -34.0;
const DOUBLE_SPACE_MS = 320;
const MAX_REACH = 7.0;
const DAY_CYCLE_SECONDS = 120;
const INITIAL_TIME_OF_DAY = 0.27; // bright mid-morning sun

const BLOCK = Object.freeze({
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  COBBLESTONE: 3,
  LOG: 4,
  LEAVES: 5,
  PLANKS: 6,
  BRICK: 7,
  GLASS: 8,
  SAND: 9,
  GLOWSTONE: 10,
  WATER: 11,
});

// Face key order: 'px' (+X), 'nx' (-X), 'py' (+Y top), 'ny' (-Y bottom), 'pz' (+Z), 'nz' (-Z)
const BLOCK_DEFS = Object.freeze({
  [BLOCK.AIR]: {
    id: BLOCK.AIR,
    key: 'air',
    name: '空气',
    solid: false,
    opaque: false,
    transparent: true,
    targetable: false,
    breakable: false,
    renderGroup: null,
    textures: null,
    particleColors: [],
  },
  [BLOCK.GRASS]: {
    id: BLOCK.GRASS,
    key: 'grass',
    name: '草方块',
    solid: true,
    opaque: true,
    transparent: false,
    targetable: true,
    breakable: true,
    renderGroup: 'opaque',
    textures: { top: 'grass_top', side: 'grass_side', bottom: 'dirt' },
    particleColors: ['#5da130', '#4d8a28', '#8b5e3c', '#734b2f'],
  },
  [BLOCK.DIRT]: {
    id: BLOCK.DIRT,
    key: 'dirt',
    name: '泥土',
    solid: true,
    opaque: true,
    transparent: false,
    targetable: true,
    breakable: true,
    renderGroup: 'opaque',
    textures: { top: 'dirt', side: 'dirt', bottom: 'dirt' },
    particleColors: ['#8b5e3c', '#734b2f', '#a17049', '#61402a'],
  },
  [BLOCK.COBBLESTONE]: {
    id: BLOCK.COBBLESTONE,
    key: 'cobblestone',
    name: '圆石',
    solid: true,
    opaque: true,
    transparent: false,
    targetable: true,
    breakable: true,
    renderGroup: 'opaque',
    textures: { top: 'cobblestone', side: 'cobblestone', bottom: 'cobblestone' },
    particleColors: ['#808487', '#686b6e', '#9c9fa3', '#525558'],
  },
  [BLOCK.LOG]: {
    id: BLOCK.LOG,
    key: 'log',
    name: '原木',
    solid: true,
    opaque: true,
    transparent: false,
    targetable: true,
    breakable: true,
    renderGroup: 'opaque',
    textures: { top: 'log_top', side: 'log_side', bottom: 'log_top' },
    particleColors: ['#6d4c2f', '#543921', '#b79263', '#8c6943'],
  },
  [BLOCK.LEAVES]: {
    id: BLOCK.LEAVES,
    key: 'leaves',
    name: '树叶',
    solid: true,
    opaque: false,
    transparent: false,
    alphaTest: 0.45,
    targetable: true,
    breakable: true,
    renderGroup: 'cutout',
    textures: { top: 'leaves', side: 'leaves', bottom: 'leaves' },
    particleColors: ['#3b7d26', '#4d9c30', '#2d611d', '#62b33d'],
  },
  [BLOCK.PLANKS]: {
    id: BLOCK.PLANKS,
    key: 'planks',
    name: '木板',
    solid: true,
    opaque: true,
    transparent: false,
    targetable: true,
    breakable: true,
    renderGroup: 'opaque',
    textures: { top: 'planks', side: 'planks', bottom: 'planks' },
    particleColors: ['#b98d56', '#9e7543', '#cca168', '#835e33'],
  },
  [BLOCK.BRICK]: {
    id: BLOCK.BRICK,
    key: 'brick',
    name: '红砖',
    solid: true,
    opaque: true,
    transparent: false,
    targetable: true,
    breakable: true,
    renderGroup: 'opaque',
    textures: { top: 'brick', side: 'brick', bottom: 'brick' },
    particleColors: ['#9f4636', '#b55442', '#7e3628', '#c8c2b6'],
  },
  [BLOCK.GLASS]: {
    id: BLOCK.GLASS,
    key: 'glass',
    name: '玻璃',
    solid: true,
    opaque: false,
    transparent: true,
    targetable: true,
    breakable: true,
    renderGroup: 'glass',
    textures: { top: 'glass', side: 'glass', bottom: 'glass' },
    particleColors: ['#d9f3ff', '#9cd8f0', '#ffffff', '#7bb9d4'],
  },
  [BLOCK.SAND]: {
    id: BLOCK.SAND,
    key: 'sand',
    name: '沙子',
    solid: true,
    opaque: true,
    transparent: false,
    targetable: true,
    breakable: true,
    renderGroup: 'opaque',
    textures: { top: 'sand', side: 'sand', bottom: 'sand' },
    particleColors: ['#dfd29c', '#cfc085', '#ece1b0', '#bcae74'],
  },
  [BLOCK.GLOWSTONE]: {
    id: BLOCK.GLOWSTONE,
    key: 'glowstone',
    name: '萤石',
    solid: true,
    opaque: true,
    transparent: false,
    emissive: true,
    targetable: true,
    breakable: true,
    renderGroup: 'emissive',
    textures: { top: 'glowstone', side: 'glowstone', bottom: 'glowstone' },
    particleColors: ['#ffe885', '#f5b942', '#fff7c2', '#c78a28'],
  },
  [BLOCK.WATER]: {
    id: BLOCK.WATER,
    key: 'water',
    name: '水面',
    solid: false,
    opaque: false,
    transparent: true,
    targetable: false,
    breakable: false,
    renderGroup: 'water',
    textures: { top: 'water', side: 'water', bottom: 'water' },
    particleColors: ['#3b87e0', '#5aa2f2', '#2b6cb8'],
  },
});

// 10 buildable block types mapped to keys 1–9 and 0 + scroll wheel
const HOTBAR_BLOCKS = Object.freeze([
  BLOCK.GRASS,
  BLOCK.DIRT,
  BLOCK.COBBLESTONE,
  BLOCK.LOG,
  BLOCK.LEAVES,
  BLOCK.PLANKS,
  BLOCK.BRICK,
  BLOCK.GLASS,
  BLOCK.SAND,
  BLOCK.GLOWSTONE,
]);

// All 16x16 procedural texture keys packed into the atlas
const TEXTURE_KEYS = Object.freeze([
  'grass_top',
  'grass_side',
  'dirt',
  'cobblestone',
  'log_top',
  'log_side',
  'leaves',
  'planks',
  'brick',
  'glass',
  'sand',
  'glowstone',
  'water',
]);

function isSolidBlock(id) {
  const def = BLOCK_DEFS[id];
  return Boolean(def && def.solid);
}

function isOpaqueBlock(id) {
  const def = BLOCK_DEFS[id];
  return Boolean(def && def.opaque);
}

function isTargetableBlock(id) {
  const def = BLOCK_DEFS[id];
  return Boolean(def && def.targetable);
}

function getBlockTextureKey(id, face) {
  const def = BLOCK_DEFS[id];
  if (!def || !def.textures) return null;
  if (face === 'py') return def.textures.top;
  if (face === 'ny') return def.textures.bottom;
  return def.textures.side;
}
