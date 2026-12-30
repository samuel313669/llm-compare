/**
 * 线条图母题库：每一幅都用 1.8px 左右的细线 + 极少量蒙德里安原色，
 * 在 260×104 的局部画布里对应词条的“批判内核”。
 * 输出的是与渲染器无关的图元描述，SVG 与 Canvas 共用同一套数据。
 */

import { PALETTE } from './constants.js';
import { createRng } from './prng.js';

export const MOTIF_BOX = Object.freeze({ x: 70, y: 374, w: 260, h: 104, scale: 1 });

function mpath(d, opts = {}) {
  const item = {
    type: 'path',
    d,
    fill: opts.fill ?? 'none',
    stroke: opts.stroke ?? 'ink',
    strokeWidth: opts.strokeWidth ?? opts.sw ?? 1.8,
  };
  if (opts.dash) item.dash = opts.dash;
  if (opts.opacity !== undefined) item.opacity = opts.opacity;
  return item;
}

function mfillPath(d, fill, opts = {}) {
  return mpath(d, { ...opts, fill, stroke: opts.stroke ?? 'ink' });
}

function mcircle(cx, cy, r, opts = {}) {
  const item = {
    type: 'circle',
    cx,
    cy,
    r,
    fill: opts.fill ?? 'none',
    stroke: opts.stroke ?? 'ink',
    strokeWidth: opts.strokeWidth ?? opts.sw ?? 1.8,
  };
  if (opts.dash) item.dash = opts.dash;
  if (opts.opacity !== undefined) item.opacity = opts.opacity;
  return item;
}

function mdot(cx, cy, r, fill) {
  return mcircle(cx, cy, r, { fill, stroke: 'none', strokeWidth: 0 });
}

function mrect(x, y, w, h, opts = {}) {
  const item = {
    type: 'rect',
    x,
    y,
    w,
    h,
    fill: opts.fill ?? 'none',
    stroke: opts.stroke ?? 'ink',
    strokeWidth: opts.strokeWidth ?? opts.sw ?? 1.8,
  };
  if (opts.dash) item.dash = opts.dash;
  if (opts.opacity !== undefined) item.opacity = opts.opacity;
  return item;
}

function mfillRect(x, y, w, h, fill, opts = {}) {
  return mrect(x, y, w, h, { ...opts, fill, stroke: opts.stroke ?? 'ink' });
}

function mline(x1, y1, x2, y2, opts = {}) {
  const item = {
    type: 'line',
    x1,
    y1,
    x2,
    y2,
    stroke: opts.stroke ?? 'ink',
    strokeWidth: opts.strokeWidth ?? opts.sw ?? 1.8,
  };
  if (opts.dash) item.dash = opts.dash;
  if (opts.opacity !== undefined) item.opacity = opts.opacity;
  return item;
}

const MOTIF_DRAWERS = {
  bladePill() {
    return [
      mpath('M28 50 L62 44 L62 62 L28 58 Z'),
      mline(34, 54, 58, 53, { sw: 1.2 }),
      mdot(42, 53, 1.8, 'yellow'),
      mpath('M62 45 L218 34 L246 51 L218 62 L62 63 Z', { sw: 2 }),
      mpath('M218 34 L246 51 L218 62', { sw: 1.4 }),
      mline(78, 55, 196, 50, { sw: 1.2, stroke: 'chalk' }),
      mfillPath('M112 22 Q112 12 122 12 L134 12 L134 32 L122 32 Q112 32 112 22 Z', 'red', { sw: 1.6 }),
      mfillPath('M134 12 L146 12 Q156 12 156 22 Q156 32 146 32 L134 32 Z', 'paper', { sw: 1.6 }),
      mline(134, 12, 134, 32, { sw: 1.4 }),
      mdot(146, 38, 1.6, 'red'),
      mdot(160, 41, 1.3, 'yellow'),
      mdot(178, 37, 1.2, 'ink'),
      mline(214, 20, 226, 20, { sw: 1.6, stroke: 'red' }),
      mline(220, 14, 220, 26, { sw: 1.6, stroke: 'red' }),
    ];
  },

  cakeSlices() {
    return [
      mcircle(100, 50, 38, { fill: 'paper', sw: 2 }),
      mcircle(100, 50, 4, { fill: 'ink', stroke: 'none', strokeWidth: 0 }),
      mline(100, 50, 110, 13),
      mline(100, 50, 127, 23),
      mline(100, 50, 137, 40),
      mline(100, 50, 137, 60),
      mline(100, 50, 127, 77),
      mline(100, 50, 110, 87),
      mdot(88, 38, 2.4, 'red'),
      mfillPath('M164 30 L198 16 Q230 30 220 54 L178 50 Z', 'yellow', { sw: 1.8 }),
      mpath('M154 34 L143 39', { sw: 1.2, dash: [3, 3], stroke: 'chalk' }),
      mline(68, 92, 196, 92, { sw: 1.6 }),
      mline(76, 92, 76, 86, { sw: 1.2 }),
      mline(88, 92, 88, 86, { sw: 1.2 }),
      mline(100, 92, 100, 86, { sw: 1.2 }),
      mline(112, 92, 112, 86, { sw: 1.2 }),
      mline(124, 92, 124, 86, { sw: 1.2 }),
      mline(196, 92, 196, 86, { sw: 1.2 }),
    ];
  },

  calendarShift() {
    return [
      mrect(52, 24, 156, 62, { fill: 'paper', sw: 2 }),
      mline(52, 40, 208, 40, { sw: 1.8 }),
      mline(52, 64, 208, 64, { sw: 1.1 }),
      mline(74.3, 40, 74.3, 86, { sw: 1.1 }),
      mline(96.6, 40, 96.6, 86, { sw: 1.1 }),
      mline(118.9, 40, 118.9, 86, { sw: 1.1 }),
      mline(141.1, 40, 141.1, 86, { sw: 1.1 }),
      mline(163.4, 40, 163.4, 86, { sw: 1.1 }),
      mline(185.7, 40, 185.7, 86, { sw: 1.1 }),
      mfillRect(164, 40, 22, 24, 'yellow', { sw: 1.6 }),
      mfillRect(186, 40, 22, 24, 'yellow', { sw: 1.6 }),
      mfillRect(75, 64, 21, 22, 'blue', { sw: 1.6 }),
      mfillRect(97, 64, 21, 22, 'blue', { sw: 1.6 }),
      mpath('M164 72 Q138 86 102 77', { sw: 2, stroke: 'red' }),
      mpath('M110 72 L101 77 L111 82', { sw: 2, stroke: 'red' }),
      mrect(68, 16, 10, 12, { fill: 'paper', sw: 1.6 }),
      mrect(182, 16, 10, 12, { fill: 'paper', sw: 1.6 }),
      mpath('M220 30 L246 30 L233 52 L246 76 L220 76 L233 52 Z', { sw: 1.6, fill: 'paper' }),
      mfillPath('M226 70 L240 70 L233 58 Z', 'red', { sw: 1 }),
      mfillPath('M225 35 L241 35 L233 46 Z', 'yellow', { sw: 1 }),
    ];
  },

  slides() {
    return [
      mfillRect(38, 26, 94, 54, 'paper', { sw: 2 }),
      mfillRect(64, 36, 98, 54, 'paper', { sw: 2 }),
      mfillRect(90, 44, 112, 52, 'paper', { sw: 2 }),
      mfillRect(90, 44, 112, 13, 'yellow', { sw: 1.8 }),
      mdot(102, 68, 2, 'red'),
      mline(108, 68, 180, 68, { sw: 1.3 }),
      mdot(102, 79, 2, 'ink'),
      mline(108, 79, 164, 79, { sw: 1.3 }),
      mdot(102, 90, 2, 'ink'),
      mline(108, 90, 148, 90, { sw: 1.3 }),
      mpath('M152 68 Q196 54 224 28', { sw: 2, stroke: 'red', dash: [4, 3] }),
      mdot(228, 24, 3.5, 'red'),
      mline(224, 12, 228, 18, { sw: 1.4, stroke: 'red' }),
      mline(238, 24, 232, 26, { sw: 1.4, stroke: 'red' }),
      mline(220, 34, 226, 30, { sw: 1.4, stroke: 'red' }),
    ];
  },

  priceTag() {
    return [
      mfillPath('M52 34 L136 24 L170 54 L136 84 L52 76 Z', 'paper', { sw: 2 }),
      mcircle(68, 42, 3.2, { fill: 'paper', sw: 1.4 }),
      mpath('M64 32 Q74 12 98 12', { sw: 1.5, stroke: 'chalk' }),
      mfillPath('M78 44 L122 40 L140 56 L122 72 L78 68 Z', 'yellow', { sw: 1.8 }),
      mdot(88, 48, 1.8, 'paper'),
      mline(92, 58, 118, 57, { sw: 1.2 }),
      mpath('M190 30 L208 30 L208 44 L226 44 L226 58 L244 58 L244 76', { sw: 2 }),
      mpath('M234 66 L244 76 L234 82', { sw: 2 }),
      mdot(214, 24, 2, 'red'),
    ];
  },

  floatingPie() {
    return [
      mcircle(130, 30, 22, { fill: 'paper', sw: 2 }),
      mpath('M130 8 L130 30 L150 38', { sw: 1.6 }),
      mdot(130, 30, 2.4, 'red'),
      mpath('M104 22 Q100 14 104 8', { sw: 1.2, stroke: 'chalk', dash: [2, 3] }),
      mpath('M156 22 Q160 14 156 8', { sw: 1.2, stroke: 'chalk', dash: [2, 3] }),
      mpath('M130 52 L130 66', { sw: 1.4, stroke: 'chalk', dash: [3, 3] }),
      mpath('M92 84 Q106 74 130 74 Q154 74 168 84', { sw: 1.8 }),
      mpath('M92 84 Q110 96 130 96 Q150 96 168 84', { sw: 1.8 }),
      mpath('M92 84 Q82 76 86 68 Q92 64 100 72', { sw: 1.6 }),
      mpath('M168 84 Q178 76 174 68 Q168 64 160 72', { sw: 1.6 }),
      mpath('M70 100 Q130 104 190 100', { sw: 1.2, stroke: 'chalk' }),
    ];
  },

  horizontalLine() {
    return [
      mline(42, 26, 218, 26, { sw: 2.4 }),
      mfillRect(78, 34, 40, 12, 'paperDeep', { sw: 1.6 }),
      mfillRect(142, 34, 40, 12, 'paperDeep', { sw: 1.6 }),
      mline(98, 46, 98, 58, { sw: 1.4 }),
      mpath('M93 54 L98 60 L103 54', { sw: 1.4 }),
      mline(162, 46, 162, 58, { sw: 1.4 }),
      mpath('M157 54 L162 60 L167 54', { sw: 1.4 }),
      mline(38, 92, 222, 92, { sw: 2 }),
      mcircle(66, 82, 6, { fill: 'paper', sw: 1.8 }),
      mpath('M74 82 Q112 78 188 82', { sw: 2.4 }),
      mpath('M188 82 L204 72 L217 82', { sw: 2 }),
      mpath('M86 80 Q72 74 62 78', { sw: 1.6 }),
      mpath('M52 90 L206 90', { sw: 1, stroke: 'red', dash: [2, 3] }),
    ];
  },

  fish() {
    return [
      mpath('M34 32 Q50 24 66 32 T98 32 T130 32 T162 32 T194 32 T226 32', { sw: 2, stroke: 'blue' }),
      mpath('M210 12 L210 56', { sw: 1.6 }),
      mpath('M210 56 Q210 70 198 68 Q188 66 192 54', { sw: 1.8 }),
      mfillPath('M78 62 Q112 38 152 58 Q116 86 78 62 Z', 'paper', { sw: 2 }),
      mfillPath('M152 58 L176 44 L174 76 Z', 'yellow', { sw: 1.8 }),
      mdot(100, 56, 2, 'ink'),
      mpath('M122 54 Q130 48 138 54', { sw: 1.4 }),
      mcircle(186, 40, 4, { sw: 1.2, stroke: 'chalk' }),
      mcircle(196, 28, 2.5, { sw: 1.2, stroke: 'chalk' }),
      mcircle(182, 22, 2, { sw: 1.2, stroke: 'chalk' }),
      mpath('M110 96 Q122 90 134 96 T158 96', { sw: 1.2, stroke: 'chalk' }),
    ];
  },

  deskLamp() {
    return [
      mline(36, 92, 224, 92, { sw: 2 }),
      mline(50, 92, 92, 92, { sw: 2.4 }),
      mpath('M70 92 L70 50 Q70 34 90 30 L128 24', { sw: 2 }),
      mfillPath('M120 16 L150 12 L162 40 L132 44 Z', 'yellow', { sw: 1.8 }),
      mpath('M142 44 L182 88', { sw: 1.2, dash: [3, 3], stroke: 'chalk' }),
      mpath('M154 38 L204 84', { sw: 1.2, dash: [3, 3], stroke: 'chalk' }),
      mcircle(188, 62, 22, { fill: 'paper', sw: 2 }),
      mline(188, 43, 188, 47, { sw: 1.2 }),
      mline(207, 62, 203, 62, { sw: 1.2 }),
      mline(188, 81, 188, 77, { sw: 1.2 }),
      mline(169, 62, 173, 62, { sw: 1.2 }),
      mline(188, 62, 188, 47, { sw: 1.8 }),
      mline(188, 62, 200, 68, { sw: 1.8 }),
      mdot(188, 62, 2, 'red'),
      mfillPath('M222 14 Q236 18 234 32 Q232 42 220 44 Q228 34 224 24 Q222 18 222 14 Z', 'paper', { sw: 1.4 }),
      mfillRect(100, 81, 34, 9, 'paper', { sw: 1.4 }),
    ];
  },

  orgScissors() {
    return [
      mfillRect(112, 14, 36, 16, 'paper', { sw: 1.8 }),
      mline(130, 30, 130, 44, { sw: 1.5 }),
      mline(82, 44, 178, 44, { sw: 1.5 }),
      mline(82, 44, 82, 54, { sw: 1.5 }),
      mline(130, 44, 130, 54, { sw: 1.5 }),
      mline(178, 44, 178, 54, { sw: 1.5 }),
      mfillRect(64, 54, 36, 18, 'paper', { sw: 1.8 }),
      mfillRect(112, 54, 36, 18, 'paperDeep', { sw: 1.8 }),
      mfillRect(160, 54, 36, 18, 'paper', { sw: 1.8 }),
      mpath('M108 50 L152 78', { sw: 1.4, stroke: 'red', dash: [3, 3] }),
      mpath('M152 50 L108 78', { sw: 1.4, stroke: 'red', dash: [3, 3] }),
      mcircle(162, 22, 6, { sw: 1.5 }),
      mcircle(162, 40, 6, { sw: 1.5 }),
      mline(156, 25, 128, 38, { sw: 1.8 }),
      mline(156, 37, 128, 24, { sw: 1.8 }),
      mpath('M148 72 Q176 86 212 82', { sw: 1.6 }),
      mpath('M204 76 L214 82 L204 88', { sw: 1.6 }),
    ];
  },

  scale() {
    return [
      mline(94, 94, 166, 94, { sw: 2.4 }),
      mfillPath('M130 92 L118 76 L142 76 Z', 'paperDeep', { sw: 1.8 }),
      mline(130, 76, 130, 34, { sw: 2 }),
      mcircle(130, 32, 5, { fill: 'paper', sw: 1.8 }),
      mline(60, 42, 200, 50, { sw: 2.2 }),
      mline(60, 42, 38, 68, { sw: 1.3 }),
      mline(60, 42, 82, 68, { sw: 1.3 }),
      mpath('M38 68 Q60 82 82 68', { sw: 1.8 }),
      mcircle(60, 50, 4, { sw: 1.5 }),
      mline(60, 54, 60, 64, { sw: 1.6 }),
      mline(51, 58, 69, 58, { sw: 1.4 }),
      mline(60, 64, 54, 70, { sw: 1.4 }),
      mline(60, 64, 66, 70, { sw: 1.4 }),
      mline(200, 50, 176, 80, { sw: 1.3 }),
      mline(200, 50, 224, 80, { sw: 1.3 }),
      mpath('M176 80 Q200 94 224 80', { sw: 1.8 }),
      mfillRect(188, 62, 22, 5, 'yellow', { sw: 1.2 }),
      mfillRect(188, 68, 22, 5, 'yellow', { sw: 1.2 }),
      mfillRect(188, 74, 22, 5, 'yellow', { sw: 1.2 }),
    ];
  },

  emptyLadder() {
    return [
      mline(58, 96, 158, 18, { sw: 2 }),
      mline(72, 98, 172, 22, { sw: 2 }),
      mline(66, 90, 80, 92, { sw: 1.8 }),
      mline(80, 79, 94, 81, { sw: 1.8 }),
      mline(94, 68, 108, 71, { sw: 1.8 }),
      mline(124, 45, 138, 48, { sw: 1.8 }),
      mline(138, 34, 152, 37, { sw: 1.8 }),
      mfillPath('M174 34 Q164 34 164 25 Q164 18 173 17 Q176 6 190 8 Q200 2 210 11 Q222 12 222 23 Q222 32 212 34 Z', 'paper', { sw: 1.8 }),
      mfillPath('M195 14 L198 20 L205 21 L200 26 L201 33 L195 29 L189 33 L190 26 L185 21 L192 20 Z', 'yellow', { sw: 1.2 }),
    ];
  },

  hanger() {
    return [
      mpath('M122 14 Q122 6 130 6 Q138 6 138 14 Q138 20 130 22 L130 28', { sw: 2 }),
      mline(130, 28, 54, 64, { sw: 2 }),
      mline(130, 28, 206, 64, { sw: 2 }),
      mline(54, 64, 206, 64, { sw: 2 }),
      mpath('M78 64 L76 96 L184 96 L182 64', { sw: 1.8 }),
      mpath('M78 64 L108 64 L130 74 L152 64 L182 64', { sw: 1.8 }),
      mdot(130, 84, 2, 'red'),
      mpath('M108 80 Q120 72 126 82 Q132 92 142 80 Q150 70 158 82 Q150 88 146 84', { sw: 1.5, stroke: 'red' }),
    ];
  },

  cup() {
    return [
      mpath('M72 88 Q130 102 188 88', { sw: 1.8 }),
      mline(94, 93, 166, 93, { sw: 1 }),
      mpath('M88 50 L96 84 Q130 92 164 84 L172 50', { sw: 2 }),
      mpath('M88 50 Q130 60 172 50', { sw: 1.6 }),
      mpath('M172 58 Q198 58 194 74 Q190 84 164 82', { sw: 1.8 }),
      mpath('M112 40 Q104 30 112 20 Q118 12 112 6', { sw: 1.5, stroke: 'chalk' }),
      mpath('M132 42 Q124 32 132 22 Q138 14 132 8', { sw: 1.5, stroke: 'chalk' }),
      mpath('M152 40 Q144 30 152 20 Q158 12 152 6', { sw: 1.5, stroke: 'chalk' }),
      mpath('M206 44 Q236 44 238 66 Q238 84 210 88', { sw: 1.6, stroke: 'red' }),
      mpath('M216 80 L208 88 L218 94', { sw: 1.6, stroke: 'red' }),
      mfillRect(206, 32, 8, 8, 'yellow', { sw: 1.4 }),
    ];
  },

  ajarDoor() {
    return [
      mpath('M78 92 L78 20 L176 20 L176 92', { sw: 2.2 }),
      mline(50, 92, 210, 92, { sw: 2 }),
      mfillPath('M84 88 L84 28 L140 38 L140 82 Z', 'paper', { sw: 1.8 }),
      mdot(132, 60, 2.4, 'ink'),
      mpath('M162 28 L162 88', { sw: 1.2, dash: [3, 3], stroke: 'chalk' }),
      mpath('M140 92 L218 92', { sw: 1.6, stroke: 'red', dash: [4, 3] }),
      mfillPath('M184 40 Q184 26 202 26 Q222 26 222 42 Q222 56 204 56 L194 64 L196 55 Q184 52 184 40 Z', 'paper', { sw: 1.5 }),
      mdot(196, 41, 2, 'ink'),
      mdot(204, 41, 2, 'ink'),
      mdot(212, 41, 2, 'ink'),
      mdot(170, 60, 2, 'yellow'),
    ];
  },

  mirror() {
    return [
      mfillPath('M64 16 Q96 6 128 18 Q150 30 148 56 Q146 82 118 90 Q86 96 62 80 Q44 64 46 42 Q48 24 64 16 Z', 'paper', { sw: 2.2 }),
      mpath('M70 24 Q94 16 120 26 Q138 36 136 56 Q134 76 112 83 Q86 88 66 74 Q54 60 56 42 Q58 30 70 24 Z', { sw: 1.1, stroke: 'chalk' }),
      mline(122, 86, 160, 70, { sw: 2.4 }),
      mline(122, 90, 156, 76, { sw: 1.2 }),
      mdot(162, 68, 4, 'yellow'),
      mcircle(94, 48, 16, { sw: 1.4 }),
      mpath('M86 58 Q94 52 102 60 Q98 66 90 62', { sw: 1.4 }),
      mpath('M94 20 L88 36 L100 48 L90 70', { sw: 1.2, stroke: 'red' }),
      mpath('M228 44 L182 50', { sw: 2 }),
      mpath('M182 50 L166 48', { sw: 1.5 }),
      mpath('M182 50 L170 56', { sw: 1.5 }),
      mdot(184, 49, 2, 'red'),
    ];
  },

  shoreLadder() {
    return [
      mcircle(54, 26, 12, { sw: 1.6 }),
      mdot(54, 26, 4, 'yellow'),
      mline(54, 6, 54, 10, { sw: 1.4 }),
      mline(38, 16, 42, 20, { sw: 1.4 }),
      mline(70, 16, 66, 20, { sw: 1.4 }),
      mfillPath('M38 78 Q130 58 222 78 L222 84 L38 84 Z', 'paper', { sw: 2 }),
      mline(38, 84, 222, 84, { sw: 1.4, stroke: 'chalk' }),
      mpath('M34 90 Q50 84 66 90 T98 90 T130 90 T162 90 T194 90 T226 90', { sw: 1.8, stroke: 'blue' }),
      mpath('M48 99 Q64 94 80 99 T112 99 T144 99 T176 99 T208 99', { sw: 1.2, stroke: 'blue' }),
      mline(112, 98, 142, 66, { sw: 2 }),
      mline(126, 100, 156, 70, { sw: 2 }),
      mline(118, 91, 132, 93, { sw: 1.6 }),
      mline(128, 81, 142, 83, { sw: 1.6 }),
      mline(138, 72, 152, 74, { sw: 1.6 }),
      mfillRect(176, 50, 30, 28, 'paper', { sw: 1.8 }),
      mfillPath('M170 50 L191 38 L212 50 Z', 'red', { sw: 1.6 }),
      mline(176, 64, 148, 58, { sw: 2 }),
      mdot(150, 58, 3, 'yellow'),
      mcircle(191, 64, 4, { sw: 1.2 }),
    ];
  },

  wallCrack() {
    return [
      mfillRect(86, 18, 100, 74, 'paper', { sw: 2 }),
      mline(86, 42, 186, 42, { sw: 1.2 }),
      mline(86, 66, 186, 66, { sw: 1.2 }),
      mline(124, 18, 124, 42, { sw: 1.2 }),
      mline(160, 18, 160, 42, { sw: 1.2 }),
      mline(104, 42, 104, 66, { sw: 1.2 }),
      mline(148, 42, 148, 66, { sw: 1.2 }),
      mline(112, 66, 112, 92, { sw: 1.2 }),
      mline(166, 66, 166, 92, { sw: 1.2 }),
      mpath('M136 18 L126 34 L142 46 L122 60 L144 72 L132 92', { sw: 2.4, stroke: 'red' }),
      mfillPath('M176 84 L198 80 L204 94 L182 98 Z', 'paperDeep', { sw: 1.8 }),
      mpath('M122 66 Q112 60 110 50', { sw: 1.5 }),
      mdot(109, 48, 3, 'yellow'),
      mpath('M120 62 Q126 56 124 50', { sw: 1.4, stroke: 'chalk' }),
    ];
  },

  crownTag() {
    return [
      mfillPath('M92 42 L84 16 L110 30 L130 12 L150 30 L176 16 L168 42 Z', 'yellow', { sw: 2 }),
      mfillPath('M94 42 L166 42 L164 52 L96 52 Z', 'paper', { sw: 1.8 }),
      mdot(84, 16, 3, 'red'),
      mdot(130, 12, 3, 'blue'),
      mdot(176, 16, 3, 'red'),
      mline(110, 52, 116, 64, { sw: 1.4 }),
      mline(150, 52, 144, 64, { sw: 1.4 }),
      mfillPath('M116 64 L144 64 L156 78 L144 92 L116 92 L104 78 Z', 'paper', { sw: 1.8 }),
      mcircle(116, 70, 2.2, { fill: 'ink', stroke: 'none', strokeWidth: 0 }),
      mline(122, 78, 142, 78, { sw: 1.2 }),
      mline(122, 84, 136, 84, { sw: 1.2 }),
      mdot(144, 84, 3, 'red'),
      mdot(62, 26, 2, 'yellow'),
      mdot(204, 30, 2, 'blue'),
      mline(210, 42, 218, 46, { sw: 1.2, stroke: 'chalk' }),
    ];
  },

  headKnot() {
    return [
      mpath('M160 96 L160 82 Q190 76 194 48 Q196 18 160 10 Q124 2 100 24 Q84 42 90 60 Q94 70 104 74 L104 90', { sw: 2.2 }),
      mpath('M90 60 L84 64 L92 68', { sw: 1.6 }),
      mpath('M116 40 Q134 18 160 28 Q182 38 176 60 Q168 78 142 74 Q118 68 116 40 Z', { sw: 1.2, stroke: 'chalk' }),
      mpath('M126 52 Q136 34 148 48 Q158 62 142 58 Q130 54 142 42 Q158 30 164 48 Q170 66 150 66 Q130 66 132 46 Q136 30 156 40 Q170 50 154 60', { sw: 1.8, stroke: 'red' }),
      mpath('M208 30 Q234 42 230 66', { sw: 1.6 }),
      mpath('M222 60 L230 68 L238 58', { sw: 1.6 }),
      mpath('M222 78 Q200 92 180 86', { sw: 1.6 }),
      mpath('M188 80 L178 86 L188 94', { sw: 1.6 }),
    ];
  },

  briefcaseClock() {
    return [
      mpath('M104 44 Q104 28 122 28 L138 28 Q156 28 156 44', { sw: 2 }),
      mrect(64, 44, 132, 50, { fill: 'paper', sw: 2.2 }),
      mfillRect(92, 40, 16, 10, 'yellow', { sw: 1.6 }),
      mfillRect(152, 40, 16, 10, 'yellow', { sw: 1.6 }),
      mline(64, 60, 196, 60, { sw: 1.1 }),
      mcircle(130, 70, 19, { fill: 'paper', sw: 1.8 }),
      mline(130, 53, 130, 57, { sw: 1.1 }),
      mline(147, 70, 143, 70, { sw: 1.1 }),
      mline(130, 87, 130, 83, { sw: 1.1 }),
      mline(113, 70, 117, 70, { sw: 1.1 }),
      mline(130, 70, 130, 58, { sw: 1.8 }),
      mline(130, 70, 142, 76, { sw: 1.8 }),
      mdot(130, 70, 2, 'red'),
      mpath('M64 74 Q48 78 44 92', { sw: 1.6 }),
      mpath('M196 74 Q212 78 216 92', { sw: 1.6 }),
    ];
  },

  horse() {
    return [
      mfillPath('M58 56 Q62 44 86 44 L166 44 Q184 44 188 56 L188 68 Q180 78 166 78 L76 78 Q58 74 58 64 Z', 'paper', { sw: 2.2 }),
      mfillPath('M168 46 L186 28 L189 14 L198 24 L214 36 L204 48 L190 52 L186 62', 'paper', { sw: 2 }),
      mpath('M189 14 L198 20', { sw: 1.6 }),
      mdot(199, 34, 2, 'blue'),
      mline(82, 78, 78, 96, { sw: 2.4 }),
      mline(100, 78, 104, 96, { sw: 2.4 }),
      mline(154, 78, 158, 96, { sw: 2.4 }),
      mline(172, 78, 168, 96, { sw: 2.4 }),
      mline(74, 96, 82, 96, { sw: 2 }),
      mline(100, 96, 108, 96, { sw: 2 }),
      mline(154, 96, 162, 96, { sw: 2 }),
      mline(164, 96, 172, 96, { sw: 2 }),
      mpath('M58 52 Q40 54 42 76', { sw: 2 }),
      mfillRect(96, 28, 40, 16, 'yellow', { sw: 1.8 }),
      mfillRect(104, 16, 24, 12, 'paperDeep', { sw: 1.8 }),
      mline(102, 44, 102, 50, { sw: 1.4 }),
      mline(130, 44, 130, 50, { sw: 1.4 }),
      mpath('M212 35 L238 18', { sw: 1.6 }),
      mline(238, 18, 238, 26, { sw: 1.2, stroke: 'chalk' }),
      mfillPath('M231 27 Q238 22 244 28 Q240 40 235 45 Q232 36 231 27 Z', 'red', { sw: 1.2 }),
      mpath('M241 25 L248 20', { sw: 1.2 }),
    ];
  },

  chives() {
    return [
      mfillPath('M76 76 L184 76 L172 96 L88 96 Z', 'paperDeep', { sw: 2 }),
      mline(84, 82, 176, 82, { sw: 1 }),
      mpath('M96 76 Q92 54 100 34', { sw: 1.8 }),
      mpath('M108 76 Q104 48 112 22', { sw: 1.8 }),
      mpath('M120 76 Q118 52 124 30', { sw: 1.8 }),
      mpath('M132 76 Q134 46 130 18', { sw: 1.8 }),
      mpath('M144 76 Q148 50 144 26', { sw: 1.8 }),
      mpath('M156 76 Q162 54 158 36', { sw: 1.8 }),
      mpath('M166 76 Q170 60 168 46', { sw: 1.8 }),
      mpath('M84 26 L152 22', { sw: 1.4, stroke: 'red', dash: [4, 3] }),
      mcircle(182, 16, 6, { sw: 1.5 }),
      mcircle(182, 32, 6, { sw: 1.5 }),
      mline(176, 20, 146, 24, { sw: 1.8 }),
      mline(176, 28, 146, 20, { sw: 1.8 }),
      mpath('M202 70 Q216 52 206 34', { sw: 1.4, dash: [3, 3], stroke: 'blue' }),
      mpath('M200 42 L206 34 L214 40', { sw: 1.4, stroke: 'blue' }),
      mline(226, 46, 226, 82, { sw: 1.2 }),
      mline(226, 54, 220, 54, { sw: 1.1 }),
      mline(226, 64, 221, 64, { sw: 1.1 }),
      mline(226, 74, 220, 74, { sw: 1.1 }),
    ];
  },

  tagFirework() {
    return [
      mfillPath('M64 46 L134 34 L172 66 L138 96 L68 88 Z', 'paper', { sw: 2.2 }),
      mcircle(80, 54, 3.2, { fill: 'paper', sw: 1.4 }),
      mpath('M78 46 Q90 24 114 20', { sw: 1.5, stroke: 'chalk' }),
      mline(188, 38, 188, 14, { sw: 1.6, stroke: 'red' }),
      mline(176, 26, 164, 18, { sw: 1.6, stroke: 'red' }),
      mline(200, 26, 212, 18, { sw: 1.6, stroke: 'red' }),
      mline(204, 40, 224, 36, { sw: 1.6, stroke: 'red' }),
      mline(172, 40, 154, 36, { sw: 1.6, stroke: 'red' }),
      mdot(188, 38, 4, 'yellow'),
      mline(92, 64, 136, 58, { sw: 1.6 }),
      mpath('M96 62 L132 62', { sw: 1.8, stroke: 'red' }),
      mline(98, 72, 132, 74, { sw: 1.4 }),
      mcircle(122, 84, 4, { fill: 'yellow', sw: 1.2 }),
    ];
  },

  barChart() {
    return [
      mline(56, 16, 56, 94, { sw: 2 }),
      mline(56, 94, 228, 94, { sw: 2 }),
      mfillRect(78, 68, 28, 26, 'paper', { sw: 1.8 }),
      mfillRect(122, 52, 28, 42, 'paper', { sw: 1.8 }),
      mfillRect(166, 34, 28, 60, 'paper', { sw: 1.8 }),
      mpath('M64 24 L214 24', { sw: 1.8, stroke: 'red', dash: [4, 3] }),
      mline(218, 24, 218, 10, { sw: 1.4, stroke: 'red' }),
      mfillPath('M218 10 L234 15 L218 20 Z', 'red', { sw: 1 }),
      mpath('M180 30 L180 18', { sw: 1.4, stroke: 'red' }),
      mpath('M175 23 L180 17 L185 23', { sw: 1.4, stroke: 'red' }),
    ];
  },

  magnifier() {
    return [
      mfillRect(40, 20, 68, 70, 'paper', { sw: 2 }),
      mline(52, 36, 94, 36, { sw: 1.6 }),
      mline(52, 48, 86, 48, { sw: 1.2 }),
      mline(52, 60, 94, 60, { sw: 1.2 }),
      mline(52, 72, 76, 72, { sw: 1.2 }),
      mcircle(88, 79, 5, { sw: 1.4, stroke: 'red' }),
      mcircle(152, 46, 30, { fill: 'paper', sw: 2.4 }),
      mcircle(152, 46, 24, { sw: 1.1, stroke: 'chalk' }),
      mline(174, 68, 214, 98, { sw: 3 }),
      mpath('M138 44 Q148 30 162 40 Q172 50 160 60 Q146 66 142 54 Q140 42 154 40', { sw: 1.7, stroke: 'blue' }),
      mpath('M154 40 L146 40 L150 48', { sw: 1.4, stroke: 'blue' }),
      mdot(120, 78, 2, 'red'),
      mdot(128, 86, 2, 'red'),
    ];
  },

  arrowsLoop() {
    return [
      mpath('M100 72 A34 34 0 0 1 126 20', { sw: 2.2 }),
      mpath('M118 15 L126 20 L117 26', { sw: 2.2 }),
      mpath('M142 20 A34 34 0 0 1 164 74', { sw: 2.2 }),
      mpath('M158 67 L164 74 L170 66', { sw: 2.2 }),
      mpath('M150 86 A34 34 0 0 1 100 72', { sw: 2.2, dash: [4, 3] }),
      mpath('M100 72 L108 80 L96 82', { sw: 2.2 }),
      mfillRect(123, 47, 14, 14, 'yellow', { sw: 1.8 }),
    ];
  },

  gridDots() {
    const dots = [];
    const xs = [138, 162, 186, 210];
    const ys = [38, 53, 68, 83];
    for (let row = 0; row < ys.length; row += 1) {
      for (let col = 0; col < xs.length; col += 1) {
        const isAccent = row === 1 && col === 2;
        dots.push(mdot(xs[col], ys[row], isAccent ? 3.4 : 2.4, isAccent ? 'red' : 'ink'));
      }
    }
    return [
      mdot(52, 54, 11, 'yellow'),
      mcircle(52, 54, 19, { sw: 1.2, stroke: 'chalk' }),
      mpath('M78 54 L102 54', { sw: 1.6 }),
      mpath('M96 49 L103 54 L96 59', { sw: 1.6 }),
      mpath('M126 26 L230 26 L230 86 L126 86 Z', { sw: 1.4, dash: [3, 3] }),
      ...dots,
      mline(126, 96, 230, 96, { sw: 1.2 }),
      mline(138, 96, 138, 92, { sw: 1.1 }),
      mline(162, 96, 162, 92, { sw: 1.1 }),
      mline(186, 96, 186, 92, { sw: 1.1 }),
      mline(210, 96, 210, 92, { sw: 1.1 }),
    ];
  },

  giftLedger() {
    return [
      mfillRect(46, 46, 68, 46, 'paper', { sw: 2.2 }),
      mfillRect(40, 32, 80, 14, 'paperDeep', { sw: 2.2 }),
      mline(80, 32, 80, 92, { sw: 2, stroke: 'red' }),
      mfillPath('M80 32 Q56 10 48 24 Q46 34 80 32 Z', 'yellow', { sw: 1.6 }),
      mfillPath('M80 32 Q104 10 112 24 Q114 34 80 32 Z', 'yellow', { sw: 1.6 }),
      mpath('M116 56 Q150 46 184 54 Q214 60 240 50 L236 84 Q208 92 178 86 Q148 80 118 88 Z', 'paper', { sw: 1.8 }),
      mline(134, 66, 158, 64, { sw: 1.3 }),
      mline(134, 74, 162, 71, { sw: 1.3 }),
      mline(134, 82, 152, 80, { sw: 1.3 }),
      mcircle(212, 70, 10, { fill: 'yellow', sw: 1.8 }),
      mline(212, 64, 212, 76, { sw: 1.4 }),
      mline(206, 70, 218, 70, { sw: 1.4 }),
    ];
  },

  zipperMouth() {
    return [
      mpath('M64 56 Q130 44 196 56', { sw: 2.2 }),
      mpath('M70 66 Q100 58 130 64 Q160 58 190 66', { sw: 1.3, stroke: 'chalk' }),
      mpath('M80 56 L86 51 L92 61 L98 51 L104 61 L110 51 L116 61 L122 51 L128 61 L134 51 L140 61 L146 51 L152 61 L158 51 L164 61 L170 51 L176 61 L182 51 L188 56', { sw: 1.8 }),
      mfillRect(188, 50, 10, 14, 'yellow', { sw: 1.6 }),
      mpath('M198 58 Q210 66 214 80', { sw: 1.8 }),
      mcircle(214, 86, 5, { sw: 1.6 }),
      mpath('M64 56 Q56 52 52 46', { sw: 1.6 }),
      mpath('M196 56 Q204 52 208 46', { sw: 1.6 }),
      mdot(110, 34, 1.5, 'chalk'),
      mdot(126, 30, 1.5, 'chalk'),
      mdot(142, 34, 1.5, 'chalk'),
    ];
  },

  birdCage() {
    return [
      mpath('M22 12 L238 12 L238 98 L22 98 Z', { sw: 1.4, dash: [4, 4], stroke: 'chalk' }),
      mfillRect(22, 12, 8, 8, 'yellow', { sw: 1.4 }),
      mfillRect(230, 90, 8, 8, 'blue', { sw: 1.4 }),
      mpath('M86 88 L86 42 Q86 16 122 16 Q158 16 158 42 L158 88', { sw: 2.2 }),
      mline(78, 88, 166, 88, { sw: 2.2 }),
      mline(98, 88, 98, 24, { sw: 1.2 }),
      mline(122, 88, 122, 16, { sw: 1.2 }),
      mline(146, 88, 146, 24, { sw: 1.2 }),
      mline(86, 44, 158, 44, { sw: 1.2 }),
      mpath('M158 44 L184 34 L184 76 L158 86', { sw: 2 }),
      mpath('M172 30 Q186 20 202 26 Q194 38 178 36 L164 46', { sw: 2 }),
      mpath('M182 26 Q190 14 202 14 Q196 24 190 30', { sw: 1.6 }),
      mdot(198, 25, 2, 'ink'),
      mpath('M160 42 Q176 40 188 34', { sw: 1.4, dash: [3, 3], stroke: 'red' }),
    ];
  },

  balance() {
    return [
      mfillPath('M62 90 L114 40 L128 52 L78 98 Z', 'paper', { sw: 1.8 }),
      mfillPath('M198 90 L146 40 L132 52 L182 98 Z', 'paper', { sw: 1.8 }),
      mfillPath('M88 52 L130 22 L172 52 L160 60 L130 40 L100 60 Z', 'paper', { sw: 1.8 }),
      mcircle(130, 10, 5, { fill: 'paper', sw: 1.6 }),
      mline(130, 15, 130, 26, { sw: 2 }),
      mline(114, 18, 146, 18, { sw: 1.8 }),
      mline(130, 26, 124, 32, { sw: 1.6 }),
      mline(130, 26, 136, 32, { sw: 1.6 }),
      mpath('M204 52 Q214 62 206 72', { sw: 1.6, stroke: 'blue' }),
      mpath('M206 72 L200 66 L208 66', { sw: 1.4, stroke: 'blue' }),
      mdot(160, 34, 2, 'red'),
    ];
  },

  candyClock() {
    return [
      mcircle(88, 52, 32, { fill: 'paper', sw: 2.2 }),
      mcircle(88, 52, 26, { sw: 1.1, stroke: 'chalk' }),
      mline(88, 22, 88, 27, { sw: 1.2 }),
      mline(116, 52, 111, 52, { sw: 1.2 }),
      mline(88, 82, 88, 77, { sw: 1.2 }),
      mline(60, 52, 65, 52, { sw: 1.2 }),
      mline(88, 52, 88, 34, { sw: 2 }),
      mline(88, 52, 104, 60, { sw: 2 }),
      mdot(88, 52, 2.5, 'red'),
      mline(150, 84, 230, 84, { sw: 2 }),
      mfillPath('M162 68 L176 58 L176 78 Z', 'paper', { sw: 1.6 }),
      mfillPath('M218 68 L204 58 L204 78 Z', 'paper', { sw: 1.6 }),
      mcircle(190, 68, 14, { fill: 'yellow', sw: 2 }),
      mline(180, 58, 180, 78, { sw: 1, stroke: 'chalk' }),
      mline(200, 58, 200, 78, { sw: 1, stroke: 'chalk' }),
      mpath('M124 38 Q142 20 160 38', { sw: 1.4, dash: [3, 3], stroke: 'blue' }),
      mpath('M160 38 L154 32 L164 32', { sw: 1.4, stroke: 'blue' }),
      mpath('M150 72 Q140 88 126 76', { sw: 1.4, dash: [3, 3], stroke: 'blue' }),
      mpath('M126 76 L134 74 L130 84', { sw: 1.4, stroke: 'blue' }),
    ];
  },

  bubble() {
    return [
      mcircle(130, 52, 42, { fill: 'paper', sw: 2.2 }),
      mcircle(130, 52, 35, { sw: 1.1, stroke: 'chalk', dash: [3, 3] }),
      mcircle(130, 44, 7, { sw: 1.8 }),
      mpath('M114 74 Q116 58 130 58 Q144 58 146 74', { sw: 1.8 }),
      mpath('M119 42 Q130 30 141 42', { sw: 2 }),
      mline(117, 44, 117, 52, { sw: 2 }),
      mline(143, 44, 143, 52, { sw: 2 }),
      mpath('M96 38 Q90 52 96 66', { sw: 1.4, stroke: 'blue' }),
      mpath('M164 38 Q170 52 164 66', { sw: 1.4, stroke: 'blue' }),
      mdot(54, 40, 2.4, 'red'),
      mdot(48, 54, 1.6, 'red'),
      mdot(206, 62, 2.4, 'yellow'),
      mdot(214, 50, 1.6, 'yellow'),
      mfillRect(96, 76, 14, 9, 'blue', { sw: 1.2 }),
    ];
  },

  flameBar() {
    return [
      mline(48, 92, 212, 92, { sw: 2 }),
      mfillRect(64, 66, 28, 26, 'paper', { sw: 1.8 }),
      mfillRect(108, 52, 28, 40, 'paper', { sw: 1.8 }),
      mfillRect(152, 38, 28, 54, 'paper', { sw: 1.8 }),
      mfillPath('M68 62 Q60 48 78 34 Q80 48 88 44 Q90 58 78 64 Z', 'red', { sw: 1.6 }),
      mfillPath('M112 48 Q104 34 122 18 Q124 34 132 30 Q134 44 122 50 Z', 'yellow', { sw: 1.6 }),
      mfillPath('M156 34 Q146 18 166 4 Q168 20 176 16 Q180 32 166 36 Z', 'blue', { sw: 1.6 }),
      mdot(208, 30, 2, 'ink'),
      mdot(214, 40, 1.5, 'chalk'),
      mpath('M198 52 L226 52 L212 70 L226 88 L198 88 L212 70 Z', { sw: 1.6, fill: 'paper' }),
      mfillPath('M204 82 L220 82 L212 72 Z', 'yellow', { sw: 1 }),
    ];
  },

  phoneHook() {
    return [
      mfillRect(88, 10, 76, 90, 'paper', { sw: 2.4 }),
      mfillRect(94, 18, 64, 72, 'paper', { sw: 1.2 }),
      mline(116, 14, 136, 14, { sw: 1.4, stroke: 'chalk' }),
      mfillPath('M118 42 L146 54 L118 66 Z', 'yellow', { sw: 1.6 }),
      mline(100, 82, 152, 82, { sw: 1.2, stroke: 'chalk' }),
      mdot(120, 82, 2, 'red'),
      mpath('M152 40 Q188 28 212 38 Q226 48 212 60 Q200 68 194 56', { sw: 2 }),
      mpath('M152 40 Q160 18 188 14', { sw: 1.4, stroke: 'chalk', dash: [3, 3] }),
      mdot(194, 56, 3, 'red'),
      mdot(190, 24, 2, 'blue'),
      mdot(200, 18, 1.5, 'blue'),
    ];
  },

  blindBox() {
    return [
      mfillRect(78, 52, 104, 42, 'paper', { sw: 2.2 }),
      mfillPath('M78 52 L54 38 L70 28 L96 44 Z', 'yellow', { sw: 1.8 }),
      mfillPath('M182 52 L206 38 L190 28 L164 44 Z', 'yellow', { sw: 1.8 }),
      mline(130, 52, 130, 94, { sw: 1.6, stroke: 'red', dash: [4, 2] }),
      mpath('M114 24 Q114 8 130 8 Q146 8 146 22 Q146 30 130 32 L130 40', { sw: 2.4 }),
      mdot(130, 44, 2.6, 'red'),
      mdot(88, 18, 2, 'blue'),
      mdot(176, 18, 2, 'red'),
      mdot(212, 66, 2, 'yellow'),
      mpath('M54 98 Q120 86 206 98', { sw: 1.2, dash: [2, 3], stroke: 'chalk' }),
    ];
  },

  earlyClock() {
    return [
      mcircle(108, 56, 34, { fill: 'paper', sw: 2.2 }),
      mcircle(108, 56, 27, { sw: 1.1, stroke: 'chalk' }),
      mpath('M78 28 Q84 12 100 20', { sw: 2 }),
      mpath('M138 28 Q132 12 116 20', { sw: 2 }),
      mdot(76, 26, 4, 'yellow'),
      mdot(140, 26, 4, 'yellow'),
      mline(84, 88, 72, 98, { sw: 2 }),
      mline(132, 88, 144, 98, { sw: 2 }),
      mline(108, 25, 108, 30, { sw: 1.2 }),
      mline(134, 56, 129, 56, { sw: 1.2 }),
      mline(108, 87, 108, 82, { sw: 1.2 }),
      mline(82, 56, 87, 56, { sw: 1.2 }),
      mline(108, 56, 94, 64, { sw: 2.4 }),
      mline(108, 56, 108, 30, { sw: 2 }),
      mdot(108, 56, 2.6, 'red'),
      mpath('M174 72 A24 24 0 0 1 222 72', { sw: 2, stroke: 'red' }),
      mline(166, 78, 230, 78, { sw: 2 }),
      mline(198, 36, 198, 28, { sw: 1.6, stroke: 'red' }),
      mline(174, 46, 168, 40, { sw: 1.6, stroke: 'red' }),
      mline(222, 46, 228, 40, { sw: 1.6, stroke: 'red' }),
      mline(158, 66, 150, 64, { sw: 1.4, stroke: 'red' }),
      mline(240, 66, 246, 64, { sw: 1.4, stroke: 'red' }),
    ];
  },
};

export const MOTIF_IDS = Object.freeze(Object.keys(MOTIF_DRAWERS));

export const MOTIF_CAPTIONS = Object.freeze({
  bladePill: '刀与止痛药',
  cakeSlices: '越来越薄的蛋糕',
  calendarShift: '被挪动的周末',
  slides: '叠起来的幻灯片',
  priceTag: '缩水的吊牌',
  floatingPie: '悬在掌心的饼',
  horizontalLine: '压低的水平线',
  fish: '河道里的鱼',
  deskLamp: '深夜台灯与钟',
  orgScissors: '被剪掉的节点',
  scale: '倾斜的天平',
  emptyLadder: '缺了一级的梯子',
  hanger: '熨平的衣架',
  cup: '续不完的杯',
  ajarDoor: '虚掩的门',
  mirror: '擦花的镜子',
  shoreLadder: '上岸的梯子',
  wallCrack: '墙上的裂缝',
  crownTag: '皇冠与吊牌',
  headKnot: '打结的脑子',
  briefcaseClock: '公文包里的钟',
  horse: '驮着货的马',
  chives: '一茬又一茬',
  tagFirework: '折扣烟花',
  barChart: '够不着的横线',
  magnifier: '放大镜与旧账',
  arrowsLoop: '追着尾巴的箭头',
  gridDots: '越切越细的点',
  giftLedger: '礼物与账本',
  zipperMouth: '拉上的嘴',
  birdCage: '笼外还是方框',
  balance: '纸牌搭的台',
  candyClock: '被等化的糖',
  bubble: '甜甜的回声',
  flameBar: '数据的火苗',
  phoneHook: '屏幕里的钩子',
  blindBox: '半开的盲盒',
  earlyClock: '八点的闹钟',
});

function resolveColor(value) {
  if (!value || value === 'none') return 'none';
  if (Object.prototype.hasOwnProperty.call(PALETTE, value)) return PALETTE[value];
  return value;
}

function normalizePrimitive(primitive) {
  const base = { ...primitive };
  if (base.stroke) base.stroke = resolveColor(base.stroke);
  if (base.fill) base.fill = resolveColor(base.fill);
  if (base.stroke && base.stroke !== 'none') {
    base.lineCap = base.lineCap ?? 'round';
    base.lineJoin = base.lineJoin ?? 'round';
  }
  return base;
}

export function getMotifPrimitives(motifId) {
  const drawer = MOTIF_DRAWERS[motifId] || MOTIF_DRAWERS.arrowsLoop;
  return drawer().map(normalizePrimitive);
}

export function buildMotifGroup(motifId) {
  return {
    type: 'group',
    x: MOTIF_BOX.x,
    y: MOTIF_BOX.y,
    scale: MOTIF_BOX.scale,
    children: getMotifPrimitives(motifId),
  };
}

export function buildSummaryFlourish(layoutSeed) {
  const rng = createRng(layoutSeed);
  const variant = rng.int(0, 2);
  const accent = rng.pick(['red', 'blue', 'yellow']);

  if (variant === 0) {
    return [
      mpath('M158 540 C176 535 196 544 218 538', { sw: 1.6 }),
      mfillRect(224, 535, 7, 7, accent, { sw: 1.2 }),
      mline(154, 535, 154, 545, { sw: 1.4, stroke: 'chalk' }),
    ].map(normalizePrimitive);
  }
  if (variant === 1) {
    return [
      mpath('M158 542 Q190 532 224 540', { sw: 1.6 }),
      mdot(232, 539, 3, accent),
      mline(160, 536, 160, 544, { sw: 1.4, stroke: 'blue' }),
    ].map(normalizePrimitive);
  }
  return [
    mpath('M158 538 L186 538', { sw: 1.6 }),
    mpath('M194 538 L230 538', { sw: 1.6 }),
    mfillPath('M154 534 L158 538 L154 542 L150 538 Z', accent, { sw: 1.2 }),
    mdot(236, 538, 2.2, 'red'),
  ].map(normalizePrimitive);
}

export const MOTIFS = Object.freeze(MOTIF_DRAWERS);