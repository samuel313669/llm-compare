/**
 * 蒙德里安几何：只占用四角、两侧细轨与底栏，把中心留给文字。
 * 所有图元（含描边）收在 20px 页边距内，且不侵入内容安全区。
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

const STROKE = 2;
const PRIMARIES = Object.freeze([PALETTE.red, PALETTE.blue, PALETTE.yellow]);

function rect(x, y, w, h, fill) {
  return {
    type: 'rect',
    x,
    y,
    w,
    h,
    fill,
    stroke: PALETTE.ink,
    strokeWidth: STROKE,
  };
}

function line(x1, y1, x2, y2, strokeWidth = STROKE) {
  return {
    type: 'line',
    x1,
    y1,
    x2,
    y2,
    stroke: PALETTE.ink,
    strokeWidth,
  };
}

function rotatePrimaries(shift) {
  const index = ((shift % 3) + 3) % 3;
  return [
    PRIMARIES[index],
    PRIMARIES[(index + 1) % 3],
    PRIMARIES[(index + 2) % 3],
  ];
}

function resolveTemplate(seed, rng) {
  const numeric = Number(seed);
  if (Number.isFinite(numeric)) {
    return ((Math.trunc(numeric) % 3) + 3) % 3;
  }
  return rng.int(0, 2);
}

function buildTopLeft(template, rng, colors) {
  const [a, b, c] = colors;
  const zone = MONDRIAN_ZONES.topLeft;
  const right = zone.x + zone.w;
  const bottom = zone.y + zone.h;
  const shapes = [];

  if (template === 0) {
    const splitX = zone.x + 50 + rng.int(-3, 3);
    const splitY = zone.y + 36 + rng.int(-2, 2);
    shapes.push(
      rect(zone.x, zone.y, splitX - zone.x, zone.h, a),
      rect(splitX, zone.y, right - splitX, splitY - zone.y, PALETTE.paper),
      rect(splitX, splitY, right - splitX, bottom - splitY, b),
      line(splitX, zone.y, splitX, bottom),
      line(splitX, splitY, right, splitY),
    );
    return shapes;
  }

  if (template === 1) {
    const bandH = 20 + rng.int(0, 4);
    const splitX = zone.x + 46 + rng.int(-3, 3);
    shapes.push(
      rect(zone.x, zone.y, zone.w, bandH, b),
      rect(zone.x, zone.y + bandH, splitX - zone.x, zone.h - bandH, PALETTE.paper),
      rect(splitX, zone.y + bandH, right - splitX, zone.h - bandH, c),
      line(zone.x, zone.y + bandH, right, zone.y + bandH),
      line(splitX, zone.y + bandH, splitX, bottom),
    );
    return shapes;
  }

  const splitX = zone.x + 38 + rng.int(-2, 3);
  const splitY = zone.y + 30 + rng.int(-2, 3);
  shapes.push(
    rect(zone.x, zone.y, splitX - zone.x, splitY - zone.y, c),
    rect(splitX, zone.y, right - splitX, splitY - zone.y, PALETTE.paper),
    rect(zone.x, splitY, splitX - zone.x, bottom - splitY, a),
    rect(splitX, splitY, right - splitX, bottom - splitY, b),
    line(splitX, zone.y, splitX, bottom),
    line(zone.x, splitY, right, splitY),
  );
  return shapes;
}

function buildTopRight(template, rng, colors) {
  const [a, b, c] = colors;
  const zone = MONDRIAN_ZONES.topRight;
  const right = zone.x + zone.w;
  const bottom = zone.y + zone.h;
  const shapes = [];

  if (template === 0) {
    const splitY = zone.y + 36 + rng.int(-2, 3);
    const splitX = zone.x + 42 + rng.int(-3, 3);
    shapes.push(
      rect(zone.x, zone.y, zone.w, splitY - zone.y, c),
      rect(zone.x, splitY, splitX - zone.x, bottom - splitY, PALETTE.paper),
      rect(splitX, splitY, right - splitX, bottom - splitY, a),
      line(zone.x, splitY, right, splitY),
      line(splitX, splitY, splitX, bottom),
    );
    return shapes;
  }

  if (template === 1) {
    const colW = 32 + rng.int(0, 6);
    const splitY = zone.y + 28 + rng.int(-2, 3);
    shapes.push(
      rect(zone.x, zone.y, colW, zone.h, a),
      rect(zone.x + colW, zone.y, zone.w - colW, splitY - zone.y, PALETTE.paperDeep),
      rect(zone.x + colW, splitY, zone.w - colW, bottom - splitY, b),
      line(zone.x + colW, zone.y, zone.x + colW, bottom),
      line(zone.x + colW, splitY, right, splitY),
    );
    return shapes;
  }

  const splitX = zone.x + 48 + rng.int(-3, 3);
  const splitY = zone.y + 38 + rng.int(-2, 2);
  shapes.push(
    rect(zone.x, zone.y, splitX - zone.x, splitY - zone.y, PALETTE.paper),
    rect(splitX, zone.y, right - splitX, splitY - zone.y, c),
    rect(zone.x, splitY, zone.w, bottom - splitY, a),
    line(splitX, zone.y, splitX, splitY),
    line(zone.x, splitY, right, splitY),
  );
  return shapes;
}

function buildRails(mode, rng, colors) {
  const [a, b, c] = colors;
  const left = MONDRIAN_ZONES.leftRail;
  const right = MONDRIAN_ZONES.rightRail;
  const leftX = left.x;
  const rightX = right.x;
  const leftMid = left.x + 6;
  const rightMid = right.x + 6;
  const railTop = left.y + 2;
  const railBottom = left.y + left.h - 4;
  const shapes = [];

  if (mode === 0) {
    const leftY = 148 + rng.int(-6, 6);
    const rightY = 396 + rng.int(-6, 6);
    const leftH = 32 + rng.int(0, 4);
    const rightH = 32 + rng.int(0, 4);
    shapes.push(
      line(leftMid, railTop, leftMid, leftY),
      rect(leftX, leftY, left.w, leftH, a),
      line(leftMid, leftY + leftH, leftMid, railBottom),
      line(rightMid, railTop, rightMid, rightY),
      rect(rightX, rightY, right.w, rightH, b),
      line(rightMid, rightY + rightH, rightMid, railBottom),
    );
    return shapes;
  }

  if (mode === 1) {
    const blockY = 268 + rng.int(-8, 8);
    const blockH = 38 + rng.int(0, 6);
    shapes.push(
      line(leftMid, railTop, leftMid, blockY),
      rect(leftX, blockY, left.w, blockH, c),
      line(leftMid, blockY + blockH, leftMid, railBottom),
      line(rightMid, railTop, rightMid, blockY),
      rect(rightX, blockY, right.w, blockH, a),
      line(rightMid, blockY + blockH, rightMid, railBottom),
    );
    return shapes;
  }

  const upperY = 154 + rng.int(-4, 4);
  const lowerY = 338 + rng.int(-4, 4);
  const rightY = 228 + rng.int(-6, 6);
  shapes.push(
    line(leftMid, railTop, leftMid, upperY),
    rect(leftX, upperY, left.w, 22, b),
    line(leftMid, upperY + 22, leftMid, lowerY),
    rect(leftX, lowerY, left.w, 22, PALETTE.paperDeep),
    line(leftMid, lowerY + 22, leftMid, railBottom),
    line(rightMid, railTop, rightMid, rightY),
    rect(rightX, rightY, right.w, 46, c),
    line(rightMid, rightY + 46, rightMid, railBottom),
  );
  return shapes;
}

function buildBottom(pattern, rng, colors) {
  const [a, b, c] = colors;
  const strip = MONDRIAN_ZONES.bottomStrip;
  const y = strip.y;
  const h = strip.h;
  const shapes = [];

  const patterns = [
    {
      widths: [78, 92, 96, 92],
      fills: [a, PALETTE.paper, b, c],
    },
    {
      widths: [62, 74, 70, 80, 72],
      fills: [c, a, PALETTE.paperDeep, b, PALETTE.paper],
    },
    {
      widths: [108, 64, 90, 96],
      fills: [PALETTE.paper, a, b, c],
    },
  ];

  const chosen = patterns[pattern];
  const widths = chosen.widths.map((width, index) => {
    if (index === chosen.widths.length - 1) return width;
    return width + rng.int(-3, 3);
  });
  const used = widths.slice(0, -1).reduce((sum, width) => sum + width, 0);
  widths[widths.length - 1] = strip.w - used;

  let x = strip.x;
  for (let i = 0; i < widths.length; i += 1) {
    shapes.push(rect(x, y, widths[i], h, chosen.fills[i]));
    if (i < widths.length - 1) {
      shapes.push(line(x + widths[i], y, x + widths[i], y + h));
    }
    x += widths[i];
  }

  return shapes;
}

export function buildMondrian(seed) {
  const rng = createRng(seed);
  const template = resolveTemplate(seed, rng);
  const railMode = rng.int(0, 2);
  const bandPattern = rng.int(0, 2);
  const colors = rotatePrimaries(rng.int(0, 2));
  const shapes = [
    ...buildTopLeft(template, rng, colors),
    ...buildTopRight(template, rng, colors),
    ...buildRails(railMode, rng, colors),
    ...buildBottom(bandPattern, rng, colors),
  ];

  return { shapes, template };
}
