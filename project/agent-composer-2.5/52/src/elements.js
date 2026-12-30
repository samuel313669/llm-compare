import { add, rotateVec, cosSin } from './geom.js';

export const ELEMENT_TYPES = [
  'plane-mirror',
  'concave-mirror',
  'convex-mirror',
  'convex-lens',
  'concave-lens',
  'prism',
  'glass-block',
  'absorber',
];

let nextId = 1;

export function newId() {
  return nextId++;
}

export function resetIdCounter(n = 1) {
  nextId = n;
}

/**
 * @typedef {object} Element
 */

/**
 * @param {string} type
 * @param {number} x
 * @param {number} y
 * @param {object} extra
 */
export function createElement(type, x, y, extra = {}) {
  const base = { id: newId(), type, x, y, angle: 0, ...extra };
  switch (type) {
    case 'plane-mirror':
      return { ...base, length: 120 };
    case 'concave-mirror':
    case 'convex-mirror':
      return { ...base, radius: 100, arcAngle: Math.PI * 0.65 };
    case 'convex-lens':
    case 'concave-lens':
      return { ...base, width: 24, height: 90, n: 1.52 };
    case 'prism':
      return { ...base, size: 80, n: 1.54 };
    case 'glass-block':
      return { ...base, width: 100, height: 50, n: 1.52 };
    case 'absorber':
      return { ...base, length: 100 };
    default:
      return base;
  }
}

/**
 * @param {Element} el
 */
export function elementSurfaces(el) {
  const { c, s } = cosSin(el.angle);
  const rot = (p) => rotateVec(p, c, s);
  const tr = (p) => add({ x: el.x, y: el.y }, rot(p));

  switch (el.type) {
    case 'plane-mirror': {
      const h = el.length / 2;
      const p1 = tr({ x: 0, y: -h });
      const p2 = tr({ x: 0, y: h });
      return [{ kind: 'mirror', p1, p2, el }];
    }
    case 'absorber': {
      const h = el.length / 2;
      const p1 = tr({ x: 0, y: -h });
      const p2 = tr({ x: 0, y: h });
      return [{ kind: 'absorber', p1, p2, el }];
    }
    case 'concave-mirror': {
      const cx = el.x - Math.cos(el.angle) * el.radius;
      const cy = el.y - Math.sin(el.angle) * el.radius;
      return [
        {
          kind: 'mirror-arc',
          center: { x: cx, y: cy },
          radius: el.radius,
          angleStart: el.angle - el.arcAngle / 2,
          angleEnd: el.angle + el.arcAngle / 2,
          reflectInside: true,
          el,
        },
      ];
    }
    case 'convex-mirror': {
      const cx = el.x + Math.cos(el.angle) * el.radius;
      const cy = el.y + Math.sin(el.angle) * el.radius;
      return [
        {
          kind: 'mirror-arc',
          center: { x: cx, y: cy },
          radius: el.radius,
          angleStart: el.angle + Math.PI - el.arcAngle / 2,
          angleEnd: el.angle + Math.PI + el.arcAngle / 2,
          reflectInside: false,
          el,
        },
      ];
    }
    case 'prism': {
      const h = (el.size * Math.sqrt(3)) / 2;
      const pts = [
        { x: 0, y: -h / 2 },
        { x: -el.size / 2, y: h / 2 },
        { x: el.size / 2, y: h / 2 },
      ].map(tr);
      return [{ kind: 'glass-polygon', points: pts, n: el.n, el }];
    }
    case 'glass-block': {
      const hw = el.width / 2;
      const hh = el.height / 2;
      const pts = [
        { x: -hw, y: -hh },
        { x: hw, y: -hh },
        { x: hw, y: hh },
        { x: -hw, y: hh },
      ].map(tr);
      return [{ kind: 'glass-polygon', points: pts, n: el.n, el }];
    }
    case 'convex-lens':
    case 'concave-lens': {
      const hw = el.width / 2;
      const hh = el.height / 2;
      const bulge = el.type === 'convex-lens' ? 14 : -14;
      const left = [
        { x: -hw, y: -hh },
        { x: -hw, y: hh },
      ].map(tr);
      const right = [
        { x: hw, y: hh },
        { x: hw, y: -hh },
      ].map(tr);
      const n = el.n;
      return [
        { kind: 'lens-face', p1: left[0], p2: left[1], n, el, bulge },
        { kind: 'lens-face', p1: right[0], p2: right[1], n, el, bulge: -bulge },
      ];
    }
    default:
      return [];
  }
}

/**
 * Light sources
 */
export function createLightSource(type, x, y, extra = {}) {
  return { id: newId(), type, x, y, angle: extra.angle ?? 0, ...extra };
}

export function presetNewtonPrism() {
  resetIdCounter();
  return {
    lightMode: 'white',
    lights: [createLightSource('laser', 140, 300, { angle: -0.08, color: [255, 255, 255] })],
    elements: [
      createElement('prism', 480, 310, { angle: Math.PI / 2.2 }),
      createElement('absorber', 900, 200, { angle: Math.PI / 2, length: 300 }),
    ],
  };
}

export function presetConvexLensFocus() {
  resetIdCounter();
  return {
    lightMode: 'mono',
    lights: [createLightSource('parallel', 120, 280, { angle: 0, count: 5, color: [80, 200, 255] })],
    elements: [createElement('convex-lens', 500, 300, { angle: Math.PI / 2 })],
  };
}

export function presetFiberTIR() {
  resetIdCounter();
  return {
    lightMode: 'mono',
    lights: [createLightSource('laser', 150, 350, { angle: -0.35, color: [255, 80, 80] })],
    elements: [
      createElement('glass-block', 500, 300, { angle: 0, width: 420, height: 36, n: 1.52 }),
    ],
  };
}

export function presetPeriscope() {
  resetIdCounter();
  return {
    lightMode: 'mono',
    lights: [createLightSource('laser', 100, 420, { angle: 0, color: [255, 200, 80] })],
    elements: [
      createElement('plane-mirror', 280, 420, { angle: -Math.PI / 4 }),
      createElement('plane-mirror', 480, 220, { angle: Math.PI / 4 }),
    ],
  };
}

export function presetRgbMix() {
  resetIdCounter();
  return {
    lightMode: 'mono',
    lights: [
      createLightSource('laser', 200, 250, { angle: 0.25, color: [255, 40, 40] }),
      createLightSource('laser', 200, 320, { angle: 0, color: [40, 255, 60] }),
      createLightSource('laser', 200, 390, { angle: -0.25, color: [40, 120, 255] }),
    ],
    elements: [],
  };
}

export const PRESETS = {
  newton: { name: '牛顿三棱镜彩虹色散', fn: presetNewtonPrism },
  lens: { name: '凸透镜平行光汇聚焦点', fn: presetConvexLensFocus },
  fiber: { name: '光纤内部全反射导光管', fn: presetFiberTIR },
  periscope: { name: '潜望镜双平面镜反射', fn: presetPeriscope },
  rgb: { name: 'RGB 三原色激光混光室', fn: presetRgbMix },
};