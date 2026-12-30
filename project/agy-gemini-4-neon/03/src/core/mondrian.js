/**
 * 蒙德里安配色体系与随机几何装饰引擎（Module 2C）
 *
 * 严格遵循 docs/plan.md 美学规范：
 * - design-rule: "合理使用负空间，整体排版要有呼吸感"
 * - design-principles: '(干净 简洁 典雅)
 * - 画布规格: 400 × 600，边距 20
 * - 标题字体: 毛笔楷体；主要文字: 汇文明朝体 + 粉笔灰
 * - 背景风格: 蒙德里安风格设计感；装饰图案: 随机几何图
 */

import { createSeededRandom } from './runtime.js';

export const FONT_STACKS = Object.freeze({
  title:
    '"KaiTi", "STKaiti", "Kaiti SC", "BiauKai", "DFKai-SB", "FZKai-Z03S", "Ma Shan Zheng", "毛笔楷体", serif',
  body:
    '"Huiwen-mincho", "汇文明朝体", "Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", "SimSun", serif',
  latin:
    '"Huiwen-mincho", "汇文明朝体", "Georgia", "Palatino Linotype", "Times New Roman", serif',
});

export const MONDRIAN_THEMES = Object.freeze({
  classic: Object.freeze({
    id: 'classic',
    name: '经典蒙德里安·纸墨',
    description: '温润馆藏纸色与经典红黄蓝秩序，配克制柔雅的粉笔灰正文',
    isDark: false,
    background: '#F7F4EC',
    surface: '#FAF8F2',
    ink: '#3D4249',
    inkSecondary: '#636972',
    muted: '#858B94',
    gridLine: '#2E3238',
    divider: '#3D4249',
    accentPrimary: '#C83E34',
    accentSecondary: '#26548A',
    accentTertiary: '#DDA32E',
    accentSoft: '#EFECE3',
  }),
  chalkboard: Object.freeze({
    id: 'chalkboard',
    name: '黑板蒙德里安·粉笔',
    description: '深邃哑光黑板底色与明润粉笔灰字迹，呈现暗调新造型主义构成',
    isDark: true,
    background: '#1E2228',
    surface: '#232830',
    ink: '#E6E3DB',
    inkSecondary: '#C2BEB4',
    muted: '#8E939B',
    gridLine: '#383F4B',
    divider: '#6E747F',
    accentPrimary: '#D9534B',
    accentSecondary: '#4D82BC',
    accentTertiary: '#E2B449',
    accentSoft: '#2A303A',
  }),
  minimal: Object.freeze({
    id: 'minimal',
    name: '极简蒙德里安·留白',
    description: '展厅雪花白与轻盈结构细线，大面积留白衬托克制原色点缀',
    isDark: false,
    background: '#FAF9F6',
    surface: '#FFFFFF',
    ink: '#454A52',
    inkSecondary: '#6B7079',
    muted: '#9499A2',
    gridLine: '#D8D5CD',
    divider: '#454A52',
    accentPrimary: '#C23B32',
    accentSecondary: '#2B5A8C',
    accentTertiary: '#D6A033',
    accentSoft: '#F2F0EA',
  }),
});

/**
 * 400×600 画布中央核心阅读与线条图安全走廊：
 * 随机几何装饰绝对禁止与该区域重叠，确保呼吸感与信息可读性。
 */
export const CONTENT_SAFE_ZONE = Object.freeze({
  x: 40,
  y: 72,
  width: 320,
  height: 472,
});

const DEFAULT_CANVAS = Object.freeze({
  width: 400,
  height: 600,
  margin: 20,
});

const SHAPE_TYPES = Object.freeze([
  'rect',
  'circle',
  'quarter-arc',
  'triangle',
  'dot-pair',
  'l-bracket',
]);

const RAIL_SHAPE_TYPES = Object.freeze([
  'rect',
  'dot-pair',
  'circle',
  'l-bracket',
  'triangle',
  'quarter-arc',
]);

/**
 * 根据主题 ID 获取蒙德里安配色主题，未知 ID 安全回退至 classic
 */
export function getTheme(themeId = 'classic') {
  if (themeId && typeof themeId === 'object' && typeof themeId.id === 'string') {
    return MONDRIAN_THEMES[themeId.id] || themeId;
  }
  const normalized = typeof themeId === 'string' ? themeId.trim().toLowerCase() : '';
  return MONDRIAN_THEMES[normalized] || MONDRIAN_THEMES.classic;
}

/**
 * 返回所有可用蒙德里安主题列表
 */
export function listThemes() {
  return [
    MONDRIAN_THEMES.classic,
    MONDRIAN_THEMES.chalkboard,
    MONDRIAN_THEMES.minimal,
  ];
}

/**
 * 判断两个轴对齐矩形 { x, y, width, height } 是否存在重叠区域
 */
export function rectsOverlap(a, b) {
  if (!a || !b) return false;
  if (a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) {
    return false;
  }
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function rectContains(outer, inner) {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

function expandRect(rect, padding) {
  return {
    x: rect.x - padding,
    y: rect.y - padding,
    width: rect.width + padding * 2,
    height: rect.height + padding * 2,
  };
}

function resolveTheme(theme) {
  if (!theme) return MONDRIAN_THEMES.classic;
  if (typeof theme === 'string') return getTheme(theme);
  const fallback = MONDRIAN_THEMES[theme.id] || MONDRIAN_THEMES.classic;
  return { ...fallback, ...theme };
}

function normalizeCanvas(canvas = DEFAULT_CANVAS) {
  const width = Number.isFinite(canvas?.width) ? canvas.width : DEFAULT_CANVAS.width;
  const height = Number.isFinite(canvas?.height) ? canvas.height : DEFAULT_CANVAS.height;
  const margin = Number.isFinite(canvas?.margin) ? canvas.margin : DEFAULT_CANVAS.margin;
  return { width, height, margin };
}

function computeSafeZone(canvas) {
  if (
    canvas.width === DEFAULT_CANVAS.width &&
    canvas.height === DEFAULT_CANVAS.height &&
    canvas.margin === DEFAULT_CANVAS.margin
  ) {
    return CONTENT_SAFE_ZONE;
  }
  const insetX = canvas.margin + 20;
  const topInset = canvas.margin + 52;
  const bottomInset = canvas.margin + 36;
  return Object.freeze({
    x: insetX,
    y: topInset,
    width: Math.max(0, canvas.width - insetX * 2),
    height: Math.max(0, canvas.height - topInset - bottomInset),
  });
}

function fmt(value) {
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? '0' : String(rounded);
}

function escapeAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function randFloat(rng, min, max) {
  return min + rng() * (max - min);
}

function randInt(rng, min, max) {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  if (hi <= lo) return lo;
  return lo + Math.floor(rng() * (hi - lo + 1));
}

function pickOne(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

function shuffleWithRng(rng, items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/**
 * 渲染蒙德里安建筑感网格背景与外缘克制色块。
 * 所有结构线与色块严格分布于外缘边距带内，完整保留内部负空间与呼吸感。
 */
export function renderMondrianBackdrop(theme, canvas = DEFAULT_CANVAS) {
  const palette = resolveTheme(theme);
  const dim = normalizeCanvas(canvas);
  const safeZone = computeSafeZone(dim);

  const { width, height, margin } = dim;
  const innerX = margin;
  const innerY = margin;
  const innerW = width - margin * 2;
  const innerH = height - margin * 2;
  const rightEdge = width - margin;
  const bottomEdge = height - margin;

  // 外缘非对称新造型主义切分坐标（仅分布在 20px 外边距带内）
  const topLeftBarW = Math.min(56, Math.round(innerW * 0.156));
  const topRightBarW = Math.min(48, Math.round(innerW * 0.133));
  const bottomLeftSoftW = Math.min(36, Math.round(innerW * 0.1));
  const bottomRightSoftW = Math.min(40, Math.round(innerW * 0.111));

  const topLeftCutX = innerX + topLeftBarW;
  const topRightCutX = rightEdge - topRightBarW;
  const bottomLeftCutX = innerX + bottomLeftSoftW;
  const bottomRightCutX = rightEdge - bottomRightSoftW;

  const headerMarkY = safeZone.y;
  const footerMarkY = safeZone.y + safeZone.height;

  const frameOpacity = palette.id === 'minimal' ? 0.95 : palette.isDark ? 0.92 : 0.78;
  const bleedOpacity = palette.id === 'minimal' ? 0.85 : palette.isDark ? 0.72 : 0.45;
  const blockOpacity = palette.id === 'minimal' ? 0.86 : 0.92;

  const svgFragment = [
    `<g data-layer="mondrian-backdrop" data-theme="${escapeAttr(palette.id)}">`,
    `  <!-- 画布底色 -->`,
    `  <rect x="0" y="0" width="${fmt(width)}" height="${fmt(height)}" fill="${palette.background}" />`,
    `  <!-- 蒙德里安外缘克制色块（严格位于边距带，不侵入核心阅读区） -->`,
    `  <rect x="0" y="0" width="${fmt(margin)}" height="${fmt(margin)}" fill="${palette.accentSoft}" />`,
    `  <rect x="${fmt(innerX)}" y="0" width="${fmt(topLeftBarW)}" height="${fmt(margin)}" fill="${palette.accentPrimary}" fill-opacity="${fmt(blockOpacity)}" />`,
    `  <rect x="${fmt(topRightCutX)}" y="0" width="${fmt(topRightBarW)}" height="${fmt(margin)}" fill="${palette.accentTertiary}" fill-opacity="${fmt(blockOpacity - 0.04)}" />`,
    `  <rect x="0" y="${fmt(innerY)}" width="${fmt(margin)}" height="${fmt(Math.max(0, headerMarkY - innerY))}" fill="${palette.accentSoft}" />`,
    `  <rect x="0" y="${fmt(bottomEdge)}" width="${fmt(margin)}" height="${fmt(margin)}" fill="${palette.accentSecondary}" fill-opacity="${fmt(blockOpacity)}" />`,
    `  <rect x="${fmt(innerX)}" y="${fmt(bottomEdge)}" width="${fmt(bottomLeftSoftW)}" height="${fmt(margin)}" fill="${palette.accentSoft}" />`,
    `  <rect x="${fmt(bottomRightCutX)}" y="${fmt(bottomEdge)}" width="${fmt(bottomRightSoftW)}" height="${fmt(margin)}" fill="${palette.accentSoft}" />`,
    `  <!-- 内部画廊留白纸面 -->`,
    `  <rect x="${fmt(innerX)}" y="${fmt(innerY)}" width="${fmt(innerW)}" height="${fmt(innerH)}" fill="${palette.surface}" />`,
    `  <!-- 延伸至画布边缘的建筑感细线网格（与主内框无缝衔接，避免透明叠色） -->`,
    `  <g stroke="${palette.gridLine}" stroke-linecap="square">`,
    `    <!-- 四角向外缘延伸的结构细线 -->`,
    `    <line x1="0" y1="${fmt(innerY)}" x2="${fmt(innerX)}" y2="${fmt(innerY)}" stroke-width="1" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <line x1="${fmt(rightEdge)}" y1="${fmt(innerY)}" x2="${fmt(width)}" y2="${fmt(innerY)}" stroke-width="1" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <line x1="0" y1="${fmt(bottomEdge)}" x2="${fmt(innerX)}" y2="${fmt(bottomEdge)}" stroke-width="1" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <line x1="${fmt(rightEdge)}" y1="${fmt(bottomEdge)}" x2="${fmt(width)}" y2="${fmt(bottomEdge)}" stroke-width="1" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <line x1="${fmt(innerX)}" y1="0" x2="${fmt(innerX)}" y2="${fmt(innerY)}" stroke-width="1" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <line x1="${fmt(innerX)}" y1="${fmt(bottomEdge)}" x2="${fmt(innerX)}" y2="${fmt(height)}" stroke-width="1" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <line x1="${fmt(rightEdge)}" y1="0" x2="${fmt(rightEdge)}" y2="${fmt(innerY)}" stroke-width="1" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <line x1="${fmt(rightEdge)}" y1="${fmt(bottomEdge)}" x2="${fmt(rightEdge)}" y2="${fmt(height)}" stroke-width="1" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <!-- 外缘非对称分隔线 -->`,
    `    <line x1="${fmt(topLeftCutX)}" y1="0" x2="${fmt(topLeftCutX)}" y2="${fmt(innerY)}" stroke-width="1" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <line x1="${fmt(topRightCutX)}" y1="0" x2="${fmt(topRightCutX)}" y2="${fmt(innerY)}" stroke-width="1" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <line x1="${fmt(bottomLeftCutX)}" y1="${fmt(bottomEdge)}" x2="${fmt(bottomLeftCutX)}" y2="${fmt(height)}" stroke-width="1" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <line x1="${fmt(bottomRightCutX)}" y1="${fmt(bottomEdge)}" x2="${fmt(bottomRightCutX)}" y2="${fmt(height)}" stroke-width="1" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <!-- 左右边距安全区对齐刻度线 -->`,
    `    <line x1="0" y1="${fmt(headerMarkY)}" x2="${fmt(innerX)}" y2="${fmt(headerMarkY)}" stroke-width="0.9" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <line x1="${fmt(rightEdge)}" y1="${fmt(headerMarkY)}" x2="${fmt(width)}" y2="${fmt(headerMarkY)}" stroke-width="0.9" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <line x1="0" y1="${fmt(footerMarkY)}" x2="${fmt(innerX)}" y2="${fmt(footerMarkY)}" stroke-width="0.9" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <line x1="${fmt(rightEdge)}" y1="${fmt(footerMarkY)}" x2="${fmt(width)}" y2="${fmt(footerMarkY)}" stroke-width="0.9" stroke-opacity="${fmt(bleedOpacity)}" />`,
    `    <!-- 主架构内框 -->`,
    `    <rect x="${fmt(innerX)}" y="${fmt(innerY)}" width="${fmt(innerW)}" height="${fmt(innerH)}" fill="none" stroke-width="1.25" stroke-opacity="${fmt(frameOpacity)}" />`,
    `  </g>`,
    `</g>`,
  ].join('\n');

  return {
    themeId: palette.id,
    svgFragment,
    safeZone,
  };
}

function buildCandidateSlots(canvas, safeZone) {
  const { width, height, margin } = canvas;
  const railLeftX = Math.max(8, margin - 12);
  const railLeftMaxX = Math.max(railLeftX + 6, margin - 4);
  const railRightX = Math.min(width - 14, width - margin + 4);
  const railRightMaxX = Math.min(width - 8, width - margin + 12);
  const railTopY = safeZone.y + 24;
  const railBottomY = safeZone.y + safeZone.height - 28;

  return {
    'top-left': {
      name: 'top-left',
      kind: 'corner',
      bounds: {
        x: margin + 4,
        y: margin + 4,
        width: 92,
        height: Math.max(20, safeZone.y - (margin + 4) - 8),
      },
    },
    'top-right': {
      name: 'top-right',
      kind: 'corner',
      bounds: {
        x: width - margin - 4 - 92,
        y: margin + 4,
        width: 92,
        height: Math.max(20, safeZone.y - (margin + 4) - 8),
      },
    },
    'bottom-left': {
      name: 'bottom-left',
      kind: 'corner',
      bounds: {
        x: margin + 4,
        y: safeZone.y + safeZone.height + 6,
        width: 84,
        height: Math.max(18, height - margin - 4 - (safeZone.y + safeZone.height + 6)),
      },
    },
    'bottom-right': {
      name: 'bottom-right',
      kind: 'corner',
      bounds: {
        x: width - margin - 4 - 84,
        y: safeZone.y + safeZone.height + 6,
        width: 84,
        height: Math.max(18, height - margin - 4 - (safeZone.y + safeZone.height + 6)),
      },
    },
    'left-rail': {
      name: 'left-rail',
      kind: 'rail',
      bounds: {
        x: railLeftX,
        y: railTopY,
        width: Math.max(6, railLeftMaxX - railLeftX),
        height: Math.max(80, railBottomY - railTopY),
      },
    },
    'right-rail': {
      name: 'right-rail',
      kind: 'rail',
      bounds: {
        x: railRightX,
        y: railTopY,
        width: Math.max(6, railRightMaxX - railRightX),
        height: Math.max(80, railBottomY - railTopY),
      },
    },
  };
}

function pickShapeColor(rng, palette) {
  const roll = rng();
  if (roll < 0.25) return palette.accentPrimary;
  if (roll < 0.49) return palette.accentSecondary;
  if (roll < 0.71) return palette.accentTertiary;
  if (roll < 0.87) return palette.gridLine;
  return palette.muted;
}

function pickOpacity(rng, isStroke, isNeutral) {
  if (isNeutral) {
    return Math.round(randFloat(rng, 0.28, 0.64) * 100) / 100;
  }
  if (isStroke) {
    return Math.round(randFloat(rng, 0.45, 0.85) * 100) / 100;
  }
  return Math.round(randFloat(rng, 0.32, 0.78) * 100) / 100;
}

function proposeShapeBBox(rng, type, slot) {
  const { x, y, width, height } = slot.bounds;
  const isRail = slot.kind === 'rail';

  let w;
  let h;

  if (isRail) {
    if (type === 'rect') {
      w = randInt(rng, 4, Math.min(6, width));
      h = randInt(rng, 14, 28);
    } else if (type === 'circle' || type === 'quarter-arc') {
      const size = randInt(rng, 5, Math.min(7, width));
      w = size;
      h = size;
    } else if (type === 'triangle') {
      w = randInt(rng, 6, Math.min(7, width));
      h = randInt(rng, 7, 10);
    } else if (type === 'dot-pair') {
      w = 5;
      h = randInt(rng, 14, 18);
    } else {
      // l-bracket
      w = randInt(rng, 5, Math.min(7, width));
      h = randInt(rng, 11, 18);
    }
  } else {
    const maxCornerH = Math.min(20, height - 4);
    if (type === 'rect') {
      w = randInt(rng, 12, 26);
      h = randInt(rng, 6, Math.min(14, maxCornerH));
    } else if (type === 'circle') {
      const size = randInt(rng, 9, Math.min(16, maxCornerH));
      w = size;
      h = size;
    } else if (type === 'quarter-arc') {
      const size = randInt(rng, 12, Math.min(18, maxCornerH));
      w = size;
      h = size;
    } else if (type === 'triangle') {
      const size = randInt(rng, 10, Math.min(16, maxCornerH));
      w = size;
      h = size;
    } else if (type === 'dot-pair') {
      w = randInt(rng, 15, 20);
      h = 5;
    } else {
      // l-bracket
      w = randInt(rng, 12, 20);
      h = randInt(rng, 10, Math.min(16, maxCornerH));
    }
  }

  w = Math.max(4, Math.min(w, width));
  h = Math.max(4, Math.min(h, height));

  const px = randInt(rng, x, x + width - w);
  const py = randInt(rng, y, y + height - h);

  return { x: px, y: py, width: w, height: h };
}

function renderShapeSvg(rng, type, bbox, color, palette, isRail) {
  const { x, y, width, height } = bbox;
  const isNeutral = color === palette.gridLine || color === palette.muted;
  const strokeWidth = isRail ? 1.2 : 1.35;
  const pad = Math.min(strokeWidth / 2 + 0.1, width / 4, height / 4);

  if (type === 'rect') {
    const outlined = rng() < 0.42;
    const opacity = pickOpacity(rng, outlined, isNeutral);
    if (outlined) {
      return {
        opacity,
        svg: `  <rect x="${fmt(x + pad)}" y="${fmt(y + pad)}" width="${fmt(width - pad * 2)}" height="${fmt(height - pad * 2)}" fill="none" stroke="${color}" stroke-width="${fmt(strokeWidth)}" stroke-opacity="${fmt(opacity)}" />`,
      };
    }
    return {
      opacity,
      svg: `  <rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(width)}" height="${fmt(height)}" fill="${color}" fill-opacity="${fmt(opacity)}" />`,
    };
  }

  if (type === 'circle') {
    const outlined = rng() < 0.5;
    const opacity = pickOpacity(rng, outlined, isNeutral);
    const cx = x + width / 2;
    const cy = y + height / 2;
    const baseR = Math.min(width, height) / 2;
    if (outlined) {
      const r = Math.max(1, baseR - pad);
      return {
        opacity,
        svg: `  <circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r)}" fill="none" stroke="${color}" stroke-width="${fmt(strokeWidth)}" stroke-opacity="${fmt(opacity)}" />`,
      };
    }
    return {
      opacity,
      svg: `  <circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(baseR)}" fill="${color}" fill-opacity="${fmt(opacity)}" />`,
    };
  }

  if (type === 'quarter-arc') {
    const outlined = rng() < 0.6;
    const opacity = pickOpacity(rng, outlined, isNeutral);
    const orientation = randInt(rng, 0, 3);
    const inset = outlined ? pad : 0;
    const x0 = x + inset;
    const y0 = y + inset;
    const size = Math.max(2, Math.min(width, height) - inset * 2);
    const x1 = x0 + size;
    const y1 = y0 + size;
    const r = size;

    let d;
    if (orientation === 0) {
      d = outlined
        ? `M ${fmt(x0)} ${fmt(y0)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x1)} ${fmt(y1)}`
        : `M ${fmt(x0)} ${fmt(y1)} L ${fmt(x0)} ${fmt(y0)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x1)} ${fmt(y1)} Z`;
    } else if (orientation === 1) {
      d = outlined
        ? `M ${fmt(x0)} ${fmt(y1)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x1)} ${fmt(y0)}`
        : `M ${fmt(x1)} ${fmt(y1)} L ${fmt(x0)} ${fmt(y1)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x1)} ${fmt(y0)} Z`;
    } else if (orientation === 2) {
      d = outlined
        ? `M ${fmt(x1)} ${fmt(y1)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x0)} ${fmt(y0)}`
        : `M ${fmt(x1)} ${fmt(y0)} L ${fmt(x1)} ${fmt(y1)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x0)} ${fmt(y0)} Z`;
    } else {
      d = outlined
        ? `M ${fmt(x1)} ${fmt(y0)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x0)} ${fmt(y1)}`
        : `M ${fmt(x0)} ${fmt(y0)} L ${fmt(x1)} ${fmt(y0)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x0)} ${fmt(y1)} Z`;
    }

    if (outlined) {
      return {
        opacity,
        svg: `  <path d="${d}" fill="none" stroke="${color}" stroke-width="${fmt(strokeWidth)}" stroke-linecap="round" stroke-opacity="${fmt(opacity)}" />`,
      };
    }
    return {
      opacity,
      svg: `  <path d="${d}" fill="${color}" fill-opacity="${fmt(opacity)}" />`,
    };
  }

  if (type === 'triangle') {
    const outlined = rng() < 0.45;
    const opacity = pickOpacity(rng, outlined, isNeutral);
    const orientation = randInt(rng, 0, 3);
    const inset = outlined ? pad : 0;
    const x0 = x + inset;
    const y0 = y + inset;
    const x1 = x + width - inset;
    const y1 = y + height - inset;

    const vertices =
      orientation === 0
        ? [
            [x0, y0],
            [x1, y0],
            [x0, y1],
          ]
        : orientation === 1
          ? [
              [x0, y0],
              [x1, y0],
              [x1, y1],
            ]
          : orientation === 2
            ? [
                [x1, y0],
                [x1, y1],
                [x0, y1],
              ]
            : [
                [x0, y0],
                [x1, y1],
                [x0, y1],
              ];

    const points = vertices.map(([px, py]) => `${fmt(px)},${fmt(py)}`).join(' ');
    if (outlined) {
      return {
        opacity,
        svg: `  <polygon points="${points}" fill="none" stroke="${color}" stroke-width="${fmt(strokeWidth)}" stroke-linejoin="miter" stroke-opacity="${fmt(opacity)}" />`,
      };
    }
    return {
      opacity,
      svg: `  <polygon points="${points}" fill="${color}" fill-opacity="${fmt(opacity)}" />`,
    };
  }

  if (type === 'dot-pair') {
    const opacity = pickOpacity(rng, false, isNeutral);
    const secondOutlined = rng() < 0.45;
    const horizontal = width >= height;
    const r = Math.max(1.5, Math.min(width, height) / 2);

    const c1 = horizontal
      ? { cx: x + r, cy: y + height / 2 }
      : { cx: x + width / 2, cy: y + r };
    const c2 = horizontal
      ? { cx: x + width - r, cy: y + height / 2 }
      : { cx: x + width / 2, cy: y + height - r };

    const secondDot = secondOutlined
      ? `<circle cx="${fmt(c2.cx)}" cy="${fmt(c2.cy)}" r="${fmt(Math.max(1, r - 0.6))}" fill="none" stroke="${color}" stroke-width="1.1" />`
      : `<circle cx="${fmt(c2.cx)}" cy="${fmt(c2.cy)}" r="${fmt(r)}" fill="${color}" />`;

    return {
      opacity,
      svg: `  <g opacity="${fmt(opacity)}"><circle cx="${fmt(c1.cx)}" cy="${fmt(c1.cy)}" r="${fmt(r)}" fill="${color}" />${secondDot}</g>`,
    };
  }

  // l-bracket
  const opacity = pickOpacity(rng, true, isNeutral);
  const orientation = randInt(rng, 0, 3);
  const x0 = x + pad;
  const y0 = y + pad;
  const x1 = x + width - pad;
  const y1 = y + height - pad;

  const d =
    orientation === 0
      ? `M ${fmt(x0)} ${fmt(y1)} L ${fmt(x0)} ${fmt(y0)} L ${fmt(x1)} ${fmt(y0)}`
      : orientation === 1
        ? `M ${fmt(x0)} ${fmt(y0)} L ${fmt(x1)} ${fmt(y0)} L ${fmt(x1)} ${fmt(y1)}`
        : orientation === 2
          ? `M ${fmt(x1)} ${fmt(y0)} L ${fmt(x1)} ${fmt(y1)} L ${fmt(x0)} ${fmt(y1)}`
          : `M ${fmt(x0)} ${fmt(y0)} L ${fmt(x0)} ${fmt(y1)} L ${fmt(x1)} ${fmt(y1)}`;

  return {
    opacity,
    svg: `  <path d="${d}" fill="none" stroke="${color}" stroke-width="${fmt(strokeWidth)}" stroke-linecap="square" stroke-linejoin="miter" stroke-opacity="${fmt(opacity)}" />`,
  };
}

/**
 * 基于确定性种子在画布外围角落与边距轨道上生成 5–7 枚极简几何装饰图形。
 * 数学上严格保证任何图形的包围盒均不与 CONTENT_SAFE_ZONE 重叠，且完全位于 [8..392] × [8..592] 内。
 */
export function renderRandomGeometry(seed, theme, canvas = DEFAULT_CANVAS) {
  const effectiveSeed = seed === undefined || seed === null ? '汉语新解' : seed;
  const rng = createSeededRandom(effectiveSeed);
  const palette = resolveTheme(theme);
  const dim = normalizeCanvas(canvas);
  const safeZone = computeSafeZone(dim);
  const cardBounds = {
    x: 8,
    y: 8,
    width: Math.max(0, dim.width - 16),
    height: Math.max(0, dim.height - 16),
  };

  const slotsMap = buildCandidateSlots(dim, safeZone);
  const cornerOrder = shuffleWithRng(rng, [
    'top-left',
    'top-right',
    'bottom-left',
    'bottom-right',
  ]);
  const railOrder = shuffleWithRng(rng, ['left-rail', 'right-rail']);

  const targetCount = randInt(rng, 5, 7);
  const slotPlan = [];

  // 优先平衡覆盖四角与至少一条外缘轨道，避免局部堆砌
  if (targetCount === 5) {
    if (rng() < 0.65) {
      slotPlan.push(...cornerOrder, railOrder[0]);
    } else {
      slotPlan.push(cornerOrder[0], cornerOrder[1], cornerOrder[2], ...railOrder);
    }
  } else if (targetCount === 6) {
    slotPlan.push(...cornerOrder, ...railOrder);
  } else {
    slotPlan.push(...cornerOrder, ...railOrder, cornerOrder[0]);
  }

  const shapes = [];
  const svgParts = [];
  const usedTypes = new Set();

  const tryPlaceInSlot = (slotName) => {
    const slot = slotsMap[slotName];
    if (!slot) return false;

    const pool = slot.kind === 'rail' ? RAIL_SHAPE_TYPES : SHAPE_TYPES;
    const preferredPool = pool.filter((t) => !usedTypes.has(t));
    const type =
      preferredPool.length > 0 && rng() < 0.78
        ? pickOne(rng, preferredPool)
        : pickOne(rng, pool);

    for (let attempt = 0; attempt < 28; attempt += 1) {
      const bbox = proposeShapeBBox(rng, type, slot);
      if (!rectContains(cardBounds, bbox)) continue;
      if (rectsOverlap(bbox, safeZone)) continue;

      const collidesWithPeer = shapes.some((existing) =>
        rectsOverlap(expandRect(existing.bbox, 6), bbox)
      );
      if (collidesWithPeer) continue;

      const color = pickShapeColor(rng, palette);
      const rendered = renderShapeSvg(rng, type, bbox, color, palette, slot.kind === 'rail');

      shapes.push({
        type,
        slot: slot.name,
        color,
        opacity: rendered.opacity,
        bbox,
      });
      svgParts.push(rendered.svg);
      usedTypes.add(type);
      return true;
    }

    return false;
  };

  for (const slotName of slotPlan) {
    const placed = tryPlaceInSlot(slotName);
    if (!placed) {
      // 安全回退至其余充裕外围槽位，保证总数为 5–7 且无重叠
      const fallbackOrder = [...railOrder, ...cornerOrder];
      for (const fallbackSlot of fallbackOrder) {
        if (tryPlaceInSlot(fallbackSlot)) break;
      }
    }
  }

  // 严格数学不变量校验：任何装饰图形绝不允许侵犯核心阅读安全区或画布安全内界
  for (const shape of shapes) {
    if (rectsOverlap(shape.bbox, safeZone)) {
      throw new Error(
        `随机几何装饰 "${shape.type}" (${shape.slot}) 与 CONTENT_SAFE_ZONE 发生重叠`
      );
    }
    if (!rectContains(cardBounds, shape.bbox)) {
      throw new Error(
        `随机几何装饰 "${shape.type}" (${shape.slot}) 超出卡片安全边界 [8..392] × [8..592]`
      );
    }
  }

  const svgFragment = [
    `<g data-layer="mondrian-geometry" data-seed="${escapeAttr(effectiveSeed)}">`,
    ...svgParts,
    `</g>`,
  ].join('\n');

  return {
    seed: effectiveSeed,
    shapes,
    svgFragment,
  };
}
