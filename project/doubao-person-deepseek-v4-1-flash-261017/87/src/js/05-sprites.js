'use strict';

/* ============================================================
 * TerraGlow · 05 程序化像素素材（物品图标、方块纹理、背景墙、装饰、裂纹）
 * 所有素材完全在 Canvas 中即时绘制，不依赖任何外部图片。
 * ============================================================ */

const itemSprites = {};
const tileSprites = {};
const wallSprites = { dirt: [], stone: [] };
const decorSprites = {};
const crackSprites = [];
let spritesReady = false;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function px(g, x, y, w, h, c) {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}

/* ------------------------- 16×16 物品像素图 ------------------------- */

function drawItemPixels(g, id) {
  const P = (x, y, w, h, c) => px(g, x, y, w, h, c);
  g.clearRect(0, 0, 16, 16);

  const stoneChunk = () => {
    P(3, 5, 10, 8, '#657181');
    P(4, 3, 8, 2, '#7f8c9c');
    P(2, 7, 2, 5, '#7c899a');
    P(12, 7, 2, 4, '#4e5a6a');
    P(4, 11, 8, 2, '#4d5969');
    P(5, 5, 2, 2, '#96a3b2');
  };

  const oreChunk = (dark, mid, light, bright) => {
    stoneChunk();
    P(4, 5, 3, 2, mid);
    P(4, 5, 2, 1, light);
    P(9, 7, 3, 3, mid);
    P(9, 7, 2, 1, bright);
    P(6, 10, 2, 2, mid);
    P(6, 10, 1, 1, light);
    P(11, 4, 2, 2, mid);
    P(11, 4, 1, 1, bright);
    P(3, 8, 1, 2, dark);
  };

  const pickaxe = (handle, handleHi, head, headHi, headDark) => {
    P(2, 12, 3, 2, handle);
    P(4, 10, 3, 2, handleHi);
    P(6, 8, 3, 2, handle);
    P(8, 6, 3, 2, handleHi);
    P(10, 4, 2, 3, handle);
    P(5, 4, 2, 2, head);
    P(7, 3, 4, 1, headHi);
    P(11, 4, 2, 2, headHi);
    P(7, 4, 5, 2, head);
    P(5, 5, 1, 2, headDark);
    P(12, 5, 1, 3, headDark);
    P(8, 2, 2, 1, headHi);
    P(3, 11, 2, 1, '#4d3120');
  };

  const sword = (blade, bladeHi, bladeDark, guard, grip) => {
    P(3, 11, 2, 2, grip);
    P(4, 10, 2, 2, grip);
    P(5, 9, 2, 2, guard);
    P(7, 9, 2, 2, guard);
    P(7, 7, 2, 2, guard);
    P(8, 8, 2, 2, bladeDark);
    P(8, 6, 2, 3, blade);
    P(9, 5, 2, 3, blade);
    P(10, 4, 2, 3, blade);
    P(11, 3, 2, 2, blade);
    P(12, 2, 2, 2, bladeHi);
    P(9, 4, 1, 3, bladeHi);
    P(11, 3, 1, 2, '#ffffff');
    P(3, 12, 2, 2, '#3e2a1f');
    P(2, 10, 2, 1, guard);
  };

  switch (id) {
    case 'torch':
      P(7, 7, 2, 8, '#7b4a2a');
      P(7, 7, 1, 8, '#b77b48');
      P(6, 8, 4, 1, '#5a351f');
      P(5, 4, 6, 4, '#f47e34');
      P(6, 2, 4, 4, '#ffad45');
      P(7, 1, 2, 5, '#ffe58a');
      P(8, 3, 1, 2, '#fff8d6');
      P(4, 5, 1, 2, '#ff9f48');
      P(11, 5, 1, 2, '#ff9f48');
      break;
    case 'wood':
      P(2, 3, 10, 4, '#7d4d2d');
      P(2, 3, 10, 1, '#bd8250');
      P(2, 6, 10, 1, '#58361f');
      P(11, 3, 3, 4, '#d8a36b');
      P(12, 4, 2, 2, '#9c663d');
      P(4, 8, 10, 4, '#865531');
      P(4, 8, 10, 1, '#d1965c');
      P(4, 11, 10, 1, '#5c3921');
      P(12, 8, 3, 4, '#e0aa70');
      P(13, 9, 2, 2, '#a36a3e');
      P(2, 12, 8, 3, '#75472a');
      P(2, 12, 8, 1, '#b37a49');
      P(9, 12, 3, 3, '#cf9860');
      P(10, 13, 1, 1, '#90603a');
      break;
    case 'planks':
    case 'stone_brick':
      if (id === 'planks') {
        P(1, 2, 14, 3, '#c58c52');
        P(1, 2, 14, 1, '#e3b277');
        P(1, 4, 14, 1, '#8d5c34');
        P(1, 6, 14, 3, '#b98049');
        P(1, 6, 14, 1, '#d9a56b');
        P(1, 8, 14, 1, '#80522f');
        P(1, 10, 14, 3, '#c58c52');
        P(1, 10, 14, 1, '#e3b277');
        P(1, 12, 14, 1, '#8d5c34');
        P(4, 3, 1, 1, '#5c3c24');
        P(11, 3, 1, 1, '#5c3c24');
        P(7, 7, 1, 1, '#5c3c24');
        P(13, 7, 1, 1, '#5c3c24');
        P(5, 11, 1, 1, '#5c3c24');
        P(10, 11, 1, 1, '#5c3c24');
      } else {
        P(1, 2, 14, 12, '#596474');
        P(1, 2, 14, 1, '#b2bdca');
        P(1, 13, 14, 1, '#485261');
        P(2, 3, 6, 4, '#8f9aa9');
        P(9, 3, 5, 4, '#98a3b1');
        P(2, 8, 4, 4, '#95a0af');
        P(7, 8, 7, 4, '#8995a4');
        P(2, 3, 6, 1, '#b6c1cd');
        P(9, 3, 5, 1, '#bdc8d4');
        P(2, 8, 4, 1, '#b4bfcc');
        P(7, 8, 7, 1, '#aebac8');
      }
      break;
    case 'stone':
      stoneChunk();
      P(6, 8, 3, 2, '#4e5a6a');
      P(10, 10, 2, 1, '#505c6c');
      P(4, 10, 2, 1, '#8e9bab');
      break;
    case 'dirt':
      P(3, 5, 10, 8, '#805337');
      P(4, 3, 8, 2, '#986645');
      P(2, 8, 2, 4, '#68412c');
      P(13, 7, 1, 5, '#68412c');
      P(5, 6, 2, 2, '#aa7850');
      P(9, 10, 2, 2, '#b0855d');
      P(9, 5, 2, 1, '#5a3a27');
      P(4, 11, 4, 1, '#5d3c29');
      break;
    case 'workbench':
      P(1, 5, 14, 3, '#c58b52');
      P(1, 5, 14, 1, '#e6b57a');
      P(1, 8, 14, 1, '#7a4d2d');
      P(2, 9, 3, 6, '#99633a');
      P(2, 9, 1, 6, '#c18a56');
      P(11, 9, 3, 6, '#8b5a34');
      P(11, 9, 1, 6, '#b47e4b');
      P(4, 11, 8, 1, '#70472a');
      P(4, 13, 8, 1, '#70472a');
      P(5, 2, 6, 1, '#aeb9c4');
      P(10, 2, 2, 2, '#7e8995');
      P(6, 3, 1, 2, '#7e8995');
      P(13, 3, 2, 2, '#d8a15c');
      break;
    case 'furnace':
      P(3, 4, 10, 11, '#667182');
      P(4, 2, 8, 2, '#7c8796');
      P(2, 7, 2, 8, '#515c6c');
      P(12, 7, 2, 7, '#485261');
      P(3, 4, 10, 1, '#9aa5b3');
      P(5, 4, 1, 8, '#535e6e');
      P(10, 4, 1, 8, '#535e6e');
      P(5, 8, 6, 5, '#2e1c1b');
      P(6, 9, 4, 4, '#dc5f2d');
      P(7, 8, 2, 4, '#ff9b3e');
      P(7, 10, 2, 2, '#ffe083');
      P(4, 14, 8, 1, '#3c4653');
      P(2, 15, 2, 1, '#303946');
      P(12, 15, 2, 1, '#303946');
      break;
    case 'copper_ore': oreChunk('#7e412b', '#c66d43', '#f1a06b', '#ffd0a2'); break;
    case 'iron_ore': oreChunk('#747e87', '#aeb9c1', '#eaf0ef', '#ffffff'); break;
    case 'gold_ore': oreChunk('#987020', '#e7ae35', '#ffe584', '#fff6bd'); break;
    case 'crystal':
      P(7, 2, 2, 12, '#39bde8');
      P(4, 5, 2, 9, '#2f9fd0');
      P(11, 4, 2, 10, '#35a9d8');
      P(7, 3, 1, 8, '#a7f5ff');
      P(4, 6, 1, 5, '#8cf0ff');
      P(11, 5, 1, 7, '#93f2ff');
      P(8, 1, 1, 3, '#defcff');
      P(12, 3, 1, 2, '#c9faff');
      P(3, 4, 1, 2, '#c1f8ff');
      P(7, 11, 2, 3, '#1d76a3');
      P(4, 12, 2, 3, '#1a6e99');
      P(11, 11, 2, 3, '#1b6f9d');
      P(6, 10, 1, 4, '#237fa9');
      P(10, 9, 1, 2, '#2a8ab6');
      break;
    case 'copper_ingot':
      P(2, 9, 12, 4, '#c66d43');
      P(3, 8, 10, 1, '#e89461');
      P(4, 7, 8, 1, '#ffc696');
      P(2, 12, 12, 1, '#7c3f29');
      P(4, 10, 3, 1, '#f5b182');
      P(10, 10, 2, 2, '#a75735');
      break;
    case 'iron_ingot':
      P(2, 9, 12, 4, '#aebac4');
      P(3, 8, 10, 1, '#d9e3e9');
      P(4, 7, 8, 1, '#f7fbfc');
      P(2, 12, 12, 1, '#6f7b86');
      P(4, 10, 4, 1, '#e6eef2');
      P(10, 10, 2, 2, '#8f9ba6');
      break;
    case 'gold_ingot':
      P(2, 9, 12, 4, '#dca22f');
      P(3, 8, 10, 1, '#f5c64c');
      P(4, 7, 8, 1, '#fff0a0');
      P(2, 12, 12, 1, '#996a1d');
      P(4, 10, 4, 1, '#ffe584');
      P(10, 10, 2, 2, '#bd8524');
      break;
    case 'healing_potion':
      P(6, 1, 4, 2, '#a97643');
      P(5, 3, 6, 2, '#d5e0e7');
      P(4, 5, 8, 3, '#c1d3dd');
      P(3, 8, 10, 6, '#f15776');
      P(4, 7, 8, 1, '#ff8ea3');
      P(4, 9, 2, 3, '#ffd3dc');
      P(9, 11, 2, 2, '#bd3b5b');
      P(3, 8, 10, 1, '#95344c');
      P(5, 6, 2, 1, '#f4fbfd');
      break;
    case 'gel':
      P(4, 6, 8, 7, '#55bae6');
      P(5, 5, 6, 2, '#8ee5ff');
      P(3, 8, 2, 4, '#4399c6');
      P(11, 8, 2, 3, '#3885b0');
      P(6, 7, 2, 2, '#d2fbff');
      P(5, 13, 6, 1, '#2d78a4');
      P(9, 11, 1, 2, '#6fd5f6');
      break;
    case 'wood_pickaxe': pickaxe('#8f623c', '#c08a55', '#c59a63', '#e8c58e', '#8f633d'); break;
    case 'copper_pickaxe': pickaxe('#8f623c', '#c08a55', '#d67d51', '#ffbe92', '#914a2e'); break;
    case 'iron_pickaxe': pickaxe('#8f623c', '#c08a55', '#bcc7d2', '#f2f8fc', '#778390'); break;
    case 'wood_sword': sword('#c59a63', '#e8c58e', '#8e633b', '#8d5a36', '#5b3b28'); break;
    case 'gold_sword': sword('#efbd3d', '#fff0a0', '#a3741e', '#b77a27', '#5b3b28'); break;
    default:
      P(4, 4, 8, 8, '#7b8796');
      P(6, 6, 4, 4, '#aab5c3');
  }
}

/* ------------------------- 16×16 方块纹理 ------------------------- */

function dirtBase(g, rnd, variant) {
  const bases = ['#7c5037', '#805339', '#784c34', '#83553a'];
  g.fillStyle = bases[variant % 4];
  g.fillRect(0, 0, 16, 16);
  for (let i = 0; i < 22; i++) {
    const x = Math.floor(rnd() * 15);
    const y = Math.floor(rnd() * 15);
    const w = 1 + Math.floor(rnd() * 2);
    const h = 1 + Math.floor(rnd() * 2);
    const c = rnd() < 0.42 ? '#8e5e42' : rnd() < 0.75 ? '#6d462f' : '#9c7250';
    px(g, x, y, w, h, c);
  }
  px(g, 2 + variant, 4, 2, 1, '#a17755');
  px(g, 10 - variant, 11, 2, 2, '#5f3c29');
  px(g, 13, 6, 1, 1, '#9f7554');
}

function stoneBase(g, rnd, variant) {
  const bases = ['#4c5667', '#4f596b', '#495364', '#515c6e'];
  g.fillStyle = bases[variant % 4];
  g.fillRect(0, 0, 16, 16);
  for (let i = 0; i < 12; i++) {
    const x = Math.floor(rnd() * 14);
    const y = Math.floor(rnd() * 14);
    const w = 2 + Math.floor(rnd() * 3);
    const h = 1 + Math.floor(rnd() * 2);
    const c = rnd() < 0.4 ? '#5d687b' : rnd() < 0.72 ? '#3f495a' : '#687488';
    px(g, x, y, w, h, c);
  }
  const cx = 3 + Math.floor(rnd() * 7);
  const cy = 3 + Math.floor(rnd() * 8);
  px(g, cx, cy, 1, 3, '#343d4d');
  px(g, cx + 1, cy + 2, 2, 1, '#343d4d');
  px(g, cx + 3, cy + 3, 1, 2, '#313a49');
  px(g, 3 + variant, 2 + (variant % 2), 3, 1, '#778398');
  px(g, 10, 13 - variant, 2, 1, '#333c4c');
}

function oreBlobs(g, rnd, variant, dark, mid, light, bright) {
  const centers = [
    [4, 5], [10, 4], [7, 10], [12, 11], [3, 12],
  ];
  for (let i = 0; i < 4; i++) {
    const c = centers[(i + variant) % centers.length];
    const x = clamp(c[0] + (i === 3 ? -1 : 0), 1, 12);
    const y = clamp(c[1], 1, 12);
    px(g, x, y, 3, 2, dark);
    px(g, x, y, 2, 2, mid);
    px(g, x, y, 1, 1, light);
    px(g, x + 1, y + 1, 1, 1, bright);
    px(g, x + 2, y + 2, 1, 1, dark);
  }
}

function drawTilePixels(g, id, variant) {
  g.clearRect(0, 0, 16, 16);
  const P = (x, y, w, h, c) => px(g, x, y, w, h, c);
  const rnd = mulberry32(9109 + id * 313 + variant * 887 + WORLD_SEED);

  if (id === T.GRASS) {
    dirtBase(g, rnd, variant);
    P(0, 0, 16, 3, '#4c9145');
    P(0, 0, 16, 1, '#77c45c');
    P(0, 3, 16, 1, '#376f3d');
    for (let x = 0; x < 16; x++) {
      const r = hash2(x, variant, 552);
      if (r < 0.34) P(x, 3, 1, 2, '#59a34c');
      if (r > 0.78) P(x, 1, 1, 3, '#69b656');
      if (r > 0.9) P(x, 2, 1, 2, '#8dd56c');
    }
    P(0, 4, 16, 1, '#5d3e2a');
    P(2 + variant, 5, 2, 1, '#8e6042');
    P(11 - variant, 7, 2, 2, '#9b6d4b');
    return;
  }
  if (id === T.DIRT) { dirtBase(g, rnd, variant); return; }
  if (id === T.STONE) { stoneBase(g, rnd, variant); return; }
  if (id === T.COPPER) { stoneBase(g, rnd, variant); oreBlobs(g, rnd, variant, '#7a3e29', '#c66d43', '#f1a06b', '#ffd1a4'); return; }
  if (id === T.IRON) { stoneBase(g, rnd, variant); oreBlobs(g, rnd, variant, '#727d86', '#aab5bd', '#e8efef', '#ffffff'); return; }
  if (id === T.GOLD) { stoneBase(g, rnd, variant); oreBlobs(g, rnd, variant, '#8d681f', '#dca432', '#ffe37f', '#fff6c0'); return; }
  if (id === T.CRYSTAL) {
    P(0, 0, 16, 16, '#1c2b45');
    const rock = ['#263a59', '#162338', '#314768', '#111c2f'];
    for (let i = 0; i < 14; i++) {
      P(Math.floor(rnd() * 15), Math.floor(rnd() * 15), 2 + Math.floor(rnd() * 2), 1 + Math.floor(rnd() * 2), rock[i % 4]);
    }
    const shards = [
      [7 + (variant % 2), 1, 2, 13, '#46c7ee', '#96f2ff'],
      [3, 5 - (variant % 2), 2, 9, '#309fd0', '#6fdcf7'],
      [11, 4 + ((variant + 1) % 2), 2, 10, '#36acd9', '#81e9fb'],
      [5, 10, 1, 5, '#237fa9', '#53c6e8'],
      [10, 11, 1, 4, '#237fa9', '#53c6e8'],
    ];
    for (const [sx, sy, sw, sh, body, hi] of shards) {
      P(sx, sy, sw, sh, body);
      P(sx, sy + 1, 1, Math.max(2, sh - 3), hi);
      P(sx, sy, 1, 2, '#d6fbff');
    }
    P(7 + (variant % 2), 8, 1, 5, '#227fa8');
    P(5, 9, 1, 2, '#b5f6ff');
    P(12, 6, 1, 2, '#b8f7ff');
    P(4, 13, 2, 1, '#1a6f98');
    P(11, 13, 2, 1, '#1a6f98');
    return;
  }
  if (id === T.BEDROCK) {
    P(0, 0, 16, 16, '#121520');
    for (let i = 0; i < 9; i++) {
      const x = Math.floor(rnd() * 13);
      const y = Math.floor(rnd() * 13);
      const w = 2 + Math.floor(rnd() * 4);
      const h = 2 + Math.floor(rnd() * 3);
      P(x, y, w, h, ['#1b1f2d', '#242738', '#323147', '#0b0d16'][i % 4]);
    }
    P(2, 2, 4, 1, '#36364b');
    P(9, 8, 5, 1, '#2e3045');
    P(5, 13, 3, 1, '#282b3e');
    P(0, 15, 16, 1, '#090b12');
    return;
  }
  if (id === T.WOOD) {
    P(0, 0, 16, 16, '#6b4328');
    P(0, 0, 2, 16, '#4d301d');
    P(2, 0, 2, 16, '#7c5130');
    P(4, 0, 2, 16, '#5e3a23');
    P(6, 0, 3, 16, '#72482b');
    P(9, 0, 2, 16, '#57351f');
    P(11, 0, 2, 16, '#7f5332');
    P(13, 0, 1, 16, '#5a3821');
    P(14, 0, 2, 16, '#4a2e1c');
    P(6, 0, 1, 16, '#94643e');
    P(11, 0, 1, 16, '#93633d');
    for (let i = 0; i < 4; i++) {
      const y = 1 + ((i * 5 + variant * 3) % 14);
      P(3 + (i % 3) * 3, y, 3, 1, '#3f2718');
      P(8 - (i % 2) * 2, y + 2, 2, 1, '#8f5d39');
    }
    if (variant === 1) { P(2, 6, 1, 3, '#4c7e46'); P(3, 8, 1, 2, '#5e9552'); }
    if (variant === 3) { P(12, 11, 1, 3, '#4c7e46'); P(13, 12, 1, 2, '#5e9552'); }
    return;
  }
  if (id === T.LEAVES) {
    const palette = ['#2b6a3c', '#347b42', '#438f48', '#59a651', '#72bd5d', '#8fd271'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const edge = x === 0 || x === 15 || y === 0 || y === 15;
        const corner = (x < 2 || x > 13) && (y < 2 || y > 13);
        const r = hash2(x + variant * 23, y + id * 7, 711);
        if (corner && r < 0.75) continue;
        if (edge && r < 0.28) continue;
        if (r < 0.08) continue;
        const idx = Math.min(5, Math.floor(r * 7.2));
        P(x, y, 1, 1, palette[idx]);
      }
    }
    for (let i = 0; i < 4; i++) {
      const x = 1 + Math.floor(hash2(i, variant, 800) * 12);
      const y = 1 + Math.floor(hash2(i, variant, 801) * 12);
      P(x, y, 3, 2, palette[(i + 2) % 4]);
      P(x + 1, y, 2, 1, palette[(i + 4) % 6]);
      P(x, y + 1, 1, 1, palette[1]);
    }
    return;
  }
  if (id === T.PLANK) {
    P(0, 0, 16, 16, '#bd864f');
    for (let row = 0; row < 3; row++) {
      const y = row * 5;
      P(0, y, 16, 1, '#dfaa6c');
      P(0, y + 1, 16, 3, row === 1 ? '#b98049' : '#c58c54');
      P(0, y + 4, 16, 1, '#80542f');
      const jx = [5, 11, 3][(row + variant) % 3];
      P(jx, y + 1, 1, 3, '#77502f');
      P(2 + ((variant + row) % 3) * 3, y + 2, 1, 1, '#5b3c23');
    }
    P(0, 15, 16, 1, '#7b512e');
    return;
  }
  if (id === T.BRICK) {
    P(0, 0, 16, 16, '#4c5767');
    const rows = [1, 8];
    for (let ri = 0; ri < 2; ri++) {
      const y = rows[ri];
      for (let bi = 0; bi < 2; bi++) {
        const off = ri === 0 ? 0 : -5;
        const x = off + bi * 9 + (ri === 0 ? 1 : 0);
        P(x, y, 8, 6, (bi + ri + variant) % 2 ? '#8d98a8' : '#95a0af');
        P(x, y, 8, 1, '#b8c2ce');
        P(x, y + 5, 8, 1, '#667283');
        P(x + 1, y + 2, 2, 1, '#a8b3c1');
      }
    }
    P(5, 1, 1, 6, '#4c5767');
    P(13, 1, 2, 6, '#4c5767');
    P(1, 8, 1, 6, '#4c5767');
    P(10, 8, 1, 6, '#4c5767');
    return;
  }
  if (id === T.WORKBENCH) {
    P(1, 5, 14, 3, '#c48a51');
    P(1, 5, 14, 1, '#e6b57a');
    P(1, 8, 14, 1, '#7a4d2d');
    P(2, 9, 3, 7, '#966139');
    P(2, 9, 1, 7, '#bf8753');
    P(11, 9, 3, 7, '#895832');
    P(11, 9, 1, 7, '#b37d4b');
    P(4, 11, 8, 1, '#70472a');
    P(4, 13, 8, 1, '#70472a');
    P(5, 2, 6, 1, '#aeb9c4');
    P(10, 2, 2, 2, '#7e8995');
    P(6, 3, 1, 2, '#7e8995');
    P(13, 3, 2, 2, '#d8a15c');
    P(1, 14, 3, 2, '#5d3c25');
    P(11, 14, 3, 2, '#553722');
    return;
  }
  if (id === T.FURNACE) {
    P(3, 3, 10, 12, '#667182');
    P(4, 1, 8, 2, '#7c8796');
    P(5, 0, 3, 1, '#8b96a4');
    P(2, 7, 2, 8, '#515c6c');
    P(12, 7, 2, 7, '#485261');
    P(3, 4, 10, 1, '#9aa5b3');
    P(5, 4, 1, 8, '#535e6e');
    P(10, 4, 1, 8, '#535e6e');
    P(4, 7, 8, 6, '#2e1c1b');
    P(5, 8, 6, 4, '#d95d2c');
    P(6, 8, 4, 4, '#ff9b3e');
    P(7, 9, 2, 2, '#ffe083');
    P(6, 6, 4, 1, '#3d2621');
    P(4, 14, 8, 1, '#3c4653');
    P(2, 15, 2, 1, '#303946');
    P(12, 15, 2, 1, '#303946');
    P(10, 12, 1, 2, '#7f8a98');
    return;
  }
  if (id === T.TORCH) {
    P(7, 6, 2, 10, '#7b4a2a');
    P(7, 6, 1, 10, '#b67a47');
    P(6, 7, 4, 1, '#59341e');
    P(6, 9, 4, 1, '#59341e');
    P(6, 4, 4, 3, '#f47e34');
    P(6, 2, 4, 3, '#ffad45');
    P(7, 1, 2, 4, '#ffe58a');
    P(8, 2, 1, 2, '#fff8d6');
    P(5, 4, 1, 2, '#ff9f48');
    P(10, 4, 1, 2, '#ff9f48');
    return;
  }
}

function drawWallPixels(g, kind, variant) {
  const rnd = mulberry32(4421 + variant * 733 + (kind === 'stone' ? 99 : 0));
  const P = (x, y, w, h, c) => px(g, x, y, w, h, c);
  if (kind === 'dirt') {
    P(0, 0, 16, 16, ['#3d302b', '#40322d', '#3a2e29', '#41332d'][variant % 4]);
    for (let i = 0; i < 18; i++) {
      const x = Math.floor(rnd() * 14);
      const y = Math.floor(rnd() * 14);
      const w = 1 + Math.floor(rnd() * 3);
      const h = 1 + Math.floor(rnd() * 2);
      P(x, y, w, h, ['#4a3932', '#332824', '#544038', '#2c2320'][i % 4]);
    }
    P(1, 2, 5, 1, '#5b463c');
    P(9, 10, 5, 1, '#2a211e');
    P(6, 13, 2, 1, '#4d3c34');
  } else {
    P(0, 0, 16, 16, ['#222c3c', '#243043', '#202a39', '#273346'][variant % 4]);
    for (let i = 0; i < 10; i++) {
      const x = Math.floor(rnd() * 13);
      const y = Math.floor(rnd() * 13);
      const w = 2 + Math.floor(rnd() * 4);
      const h = 1 + Math.floor(rnd() * 2);
      P(x, y, w, h, ['#2c394d', '#1a2332', '#344257', '#18202e'][i % 4]);
    }
    P(2, 1, 7, 1, '#3b4b63');
    P(0, 5, 9, 1, '#151d2a');
    P(8, 6, 1, 4, '#151d2a');
    P(3, 10, 7, 1, '#35445c');
    P(11, 11, 4, 1, '#172030');
    P(5, 14, 4, 1, '#121a27');
  }
}

function drawDecorPixels(g, kind, variant) {
  g.clearRect(0, 0, 16, 16);
  const P = (x, y, w, h, c) => px(g, x, y, w, h, c);
  const rnd = mulberry32(7001 + hashString(kind) % 1000 + variant * 71);
  if (kind === 'grass') {
    for (let i = 0; i < 5; i++) {
      const x = 2 + i * 2 + Math.floor(rnd() * 2);
      const h = 3 + Math.floor(rnd() * 4);
      P(x, 16 - h, 1, h, i % 2 ? '#6ab85a' : '#4d9748');
      if (i % 2 === 0) P(x + 1, 15 - h, 1, 2, '#85ce6c');
    }
  } else if (kind === 'flower' || kind === 'flowerYellow' || kind === 'flowerCyan') {
    const petal = kind === 'flower' ? '#ff6e78' : kind === 'flowerYellow' ? '#ffd463' : '#78e3ff';
    const center = kind === 'flowerYellow' ? '#fff3b5' : kind === 'flowerCyan' ? '#f0fdff' : '#ffe18a';
    P(7, 8, 1, 8, '#4f9549');
    P(6, 11, 1, 2, '#69b45a');
    P(5, 6, 2, 2, petal);
    P(9, 6, 2, 2, petal);
    P(7, 4, 2, 2, petal);
    P(7, 8, 2, 2, '#ff9fae');
    P(7, 6, 2, 2, center);
  } else if (kind === 'mushroom') {
    P(7, 9, 2, 7, '#8db9c7');
    P(7, 9, 1, 7, '#c5e8ee');
    P(4, 6, 8, 3, '#3b9bc8');
    P(5, 5, 6, 2, '#62d5f2');
    P(6, 5, 2, 1, '#c5f8ff');
    P(9, 7, 1, 1, '#bdf5ff');
    P(4, 8, 8, 1, '#2d7ea5');
  } else if (kind === 'pebble') {
    P(5, 12, 5, 3, '#6d7682');
    P(6, 11, 3, 1, '#98a1ac');
    P(10, 13, 2, 2, '#525b67');
  }
}

/* ------------------------- 裂纹叠层 ------------------------- */

function drawCrackSprite(stage) {
  const c = makeCanvas(32, 32);
  const g = c.getContext('2d');
  const rnd = mulberry32(661 + stage * 13);
  const lines = [
    [[16, 16], [9, 10]], [[16, 16], [24, 10]], [[9, 10], [4, 14]], [[16, 16], [12, 24]],
    [[16, 16], [25, 21]], [[25, 21], [28, 27]], [[12, 24], [6, 28]], [[9, 10], [12, 4]],
    [[24, 10], [28, 6]], [[12, 24], [19, 28]], [[4, 14], [2, 19]], [[25, 21], [20, 14]],
  ];
  const count = [4, 7, 10, 12][stage];
  g.lineCap = 'square';
  g.lineJoin = 'miter';
  for (let i = 0; i < count; i++) {
    const seg = lines[i];
    g.strokeStyle = stage >= 3 ? 'rgba(10,8,14,0.94)' : 'rgba(12,9,15,0.84)';
    g.lineWidth = i < 4 ? 2.4 : 1.8;
    g.beginPath();
    g.moveTo(seg[0][0], seg[0][1]);
    const ex = seg[1][0] + (i > 3 ? Math.round(rnd() * 2 - 1) : 0);
    const ey = seg[1][1] + (i > 3 ? Math.round(rnd() * 2 - 1) : 0);
    g.lineTo(ex, ey);
    g.stroke();
    if (i < 5) {
      g.strokeStyle = 'rgba(255,230,190,0.2)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(seg[0][0] + 1, seg[0][1]);
      g.lineTo(ex + 1, ey);
      g.stroke();
    }
  }
  return c;
}

/* ------------------------- 素材初始化 ------------------------- */

function upscalePixelCanvas(src, scale, size) {
  const c = makeCanvas(size, size);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0, size, size);
  return c;
}

function initSprites() {
  if (spritesReady) return;
  spritesReady = true;

  for (const id of ALL_ITEM_IDS) {
    const c = makeCanvas(16, 16);
    drawItemPixels(c.getContext('2d'), id);
    itemSprites[id] = c;
  }

  const variantTiles = [T.GRASS, T.DIRT, T.STONE, T.COPPER, T.IRON, T.GOLD, T.CRYSTAL, T.BEDROCK, T.WOOD, T.LEAVES, T.PLANK, T.BRICK];
  for (const id of variantTiles) {
    tileSprites[id] = [];
    for (let v = 0; v < 4; v++) {
      const t = makeCanvas(16, 16);
      drawTilePixels(t.getContext('2d'), id, v);
      tileSprites[id].push(upscalePixelCanvas(t, 2, 32));
    }
  }
  for (const id of [T.WORKBENCH, T.FURNACE, T.TORCH]) {
    const t = makeCanvas(16, 16);
    drawTilePixels(t.getContext('2d'), id, 0);
    tileSprites[id] = [upscalePixelCanvas(t, 2, 32)];
  }

  for (const kind of ['dirt', 'stone']) {
    for (let v = 0; v < 4; v++) {
      const t = makeCanvas(16, 16);
      drawWallPixels(t.getContext('2d'), kind, v);
      wallSprites[kind].push(upscalePixelCanvas(t, 2, 32));
    }
  }

  for (const kind of ['grass', 'flower', 'flowerYellow', 'flowerCyan', 'mushroom', 'pebble']) {
    decorSprites[kind] = [];
    for (let v = 0; v < 3; v++) {
      const t = makeCanvas(16, 16);
      drawDecorPixels(t.getContext('2d'), kind, v);
      decorSprites[kind].push(upscalePixelCanvas(t, 2, 32));
    }
  }

  for (let i = 0; i < 4; i++) crackSprites.push(drawCrackSprite(i));
}

function drawDomItemIcon(canvas, itemId, cssSize) {
  const bs = Math.max(48, Math.round((cssSize || 36) * 2));
  canvas.width = bs;
  canvas.height = bs;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, bs, bs);
  if (itemId && itemSprites[itemId]) g.drawImage(itemSprites[itemId], 0, 0, bs, bs);
}

function drawItemSprite(ctx, itemId, x, y, size) {
  const sp = itemSprites[itemId];
  if (!sp) return;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sp, x, y, size, size);
}