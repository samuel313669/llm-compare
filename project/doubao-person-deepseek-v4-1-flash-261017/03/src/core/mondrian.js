/**
 * 蒙德里安风格随机几何构图。
 * 原则：只在四角、侧边窄轨与底部条带出现，始终给文字和线条图留出负空间。
 * 所有区块都收在 20px 页边距内（含描边），且不侵入内容安全区。
 */

import { PALETTE } from './constants.js';
import { createRng } from './prng.js';

export const MONDRIAN_ZONES = Object.freeze({
  topLeft: { x: 21, y: 21, w: 82, h: 66 },
  topRight: { x: 293, y: 21, w: 86, h: 66 },
  leftRail: { x: 21, y: 126, w: 12, h: 354 },
  rightRail: { x: 367, y: 126, w: 12, h: 354 },
  bottomStrip: { x: 21, y: 561, w: 358, h: 18 },
});

export const CONTENT_SAFE_ZONES = Object.freeze({
  title: { x: 118, y: 24, w: 164, h: 68 },
  trilingual: { x: 42, y: 108, w: 316, h: 126 },
  explanation: { x: 36, y: 236, w: 324, h: 136 },
  motif: { x: 60, y: 372, w: 280, h: 114 },
  summary: { x: 42, y: 488, w: 316, h: 64 },
});

const PRIMARY_NAMES = ['red', 'blue', 'yellow'];

function rect(shapes, x, y, w, h, fill, stroke = PALETTE.ink, strokeWidth = 2) {
  shapes.push({
    type: 'rect',
    x,
    y,
    w,
    h,
    fill: fill || 'none',
    stroke: stroke || 'none',
    strokeWidth: stroke ? strokeWidth : 0,
  });
}

function line(shapes, x1, y1, x2, y2, stroke = PALETTE.ink, strokeWidth = 1.5, dash) {
  const item = {
    type: 'line',
    x1,
    y1,
    x2,
    y2,
    stroke,
    strokeWidth,
  };
  if (dash) item.dash = dash;
  shapes.push(item);
}

function buildTopLeft(shapes, template, c) {
  if (template === 0) {
    rect(shapes, 21, 21, 32, 66, c[0]);
    rect(shapes, 53, 21, 30, 34, PALETTE.paper);
    rect(shapes, 83, 21, 20, 34, c[1]);
    rect(shapes, 53, 55, 30, 32, PALETTE.paperDeep);
    rect(shapes, 83, 55, 20, 32, c[2]);
    return;
  }
  if (template === 1) {
    rect(shapes, 21, 21, 30, 66, c[0]);
    rect(shapes, 51, 21, 52, 32, PALETTE.paper);
    rect(shapes, 51, 53, 26, 34, c[2]);
    rect(shapes, 77, 53, 26, 34, PALETTE.paperDeep);
    return;
  }
  rect(shapes, 21, 21, 82, 24, c[0]);
  rect(shapes, 21, 45, 28, 42, PALETTE.paper);
  rect(shapes, 49, 45, 54, 20, c[1]);
  rect(shapes, 49, 65, 54, 22, PALETTE.paperDeep);
}

function buildTopRight(shapes, template, c) {
  if (template === 0) {
    rect(shapes, 293, 21, 28, 38, PALETTE.paper);
    rect(shapes, 321, 21, 58, 38, c[1]);
    rect(shapes, 293, 59, 42, 28, c[2]);
    rect(shapes, 335, 59, 44, 28, PALETTE.paper);
    return;
  }
  if (template === 1) {
    rect(shapes, 293, 21, 86, 22, c[1]);
    rect(shapes, 293, 43, 42, 44, PALETTE.paper);
    rect(shapes, 335, 43, 44, 20, c[2]);
    rect(shapes, 335, 63, 44, 24, c[0]);
    return;
  }
  rect(shapes, 293, 21, 26, 66, c[2]);
  rect(shapes, 319, 21, 60, 40, PALETTE.paper);
  rect(shapes, 319, 61, 60, 26, c[1]);
}

function buildRails(shapes, rng, c) {
  const mode = rng.int(0, 2);
  const railColor = rng.pick(c);
  const accentTop = rng.int(128, 170);
  const accentHeight = rng.int(22, 36);

  if (mode !== 1) {
    line(shapes, 29, 126, 29, accentTop, PALETTE.ink, 1.4);
    rect(shapes, 21, accentTop, 12, accentHeight, railColor);
    line(shapes, 29, accentTop + accentHeight, 29, 470, PALETTE.ink, 1.4);
  }

  if (mode !== 0) {
    const rightTop = rng.int(150, 204);
    const rightHeight = rng.int(20, 34);
    line(shapes, 371, 126, 371, rightTop, PALETTE.ink, 1.4);
    rect(shapes, 367, rightTop, 12, rightHeight, rng.pick(c));
    line(shapes, 371, rightTop + rightHeight, 371, 470, PALETTE.ink, 1.4);
  }
}

function buildBottomStrip(shapes, rng, c) {
  const patterns = [
    {
      widths: [54, 46, 92, 30, 74, 62],
      colors: [c[0], PALETTE.paper, c[1], PALETTE.paperDeep, c[2], PALETTE.paper],
    },
    {
      widths: [40, 84, 34, 106, 48, 46],
      colors: [PALETTE.paper, c[1], c[0], PALETTE.paper, c[2], PALETTE.paperDeep],
    },
    {
      widths: [68, 28, 74, 42, 62, 84],
      colors: [c[2], PALETTE.paper, PALETTE.paperDeep, c[0], PALETTE.paper, c[1]],
    },
  ];
  const pattern = patterns[rng.int(0, patterns.length - 1)];
  let cursor = 21;
  for (let i = 0; i < pattern.widths.length; i += 1) {
    const w = pattern.widths[i];
    rect(shapes, cursor, 561, w, 18, pattern.colors[i]);
    cursor += w;
  }
}

export function buildMondrian(layoutSeed) {
  const rng = createRng(layoutSeed);
  const template = rng.int(0, 2);
  const shuffledNames = rng.shuffle(PRIMARY_NAMES);
  const colors = shuffledNames.map((name) => PALETTE[name]);
  const shapes = [];

  buildTopLeft(shapes, template, colors);
  buildTopRight(shapes, template, colors);
  buildRails(shapes, rng, colors);
  buildBottomStrip(shapes, rng, colors);

  return {
    template,
    colors,
    shapes,
  };
}