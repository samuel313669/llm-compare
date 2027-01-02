/** 11-tier fruit chain — radii strictly increasing (logical pixels). */
export const FRUIT_NAMES = [
  '葡萄',
  '樱桃',
  '橘子',
  '柠檬',
  '猕猴桃',
  '番茄',
  '桃子',
  '菠萝',
  '椰子',
  '半个西瓜',
  '大西瓜',
];

export const FRUIT_RADII = [14, 18, 22, 27, 33, 40, 48, 57, 68, 81, 97];

export const MAX_LEVEL = FRUIT_RADII.length;
export const DROP_POOL_MAX = 5;
export const ULTIMATE_LEVEL = MAX_LEVEL;

export function fruitRadius(level) {
  const idx = level - 1;
  if (idx < 0 || idx >= FRUIT_RADII.length) return FRUIT_RADII[FRUIT_RADII.length - 1];
  return FRUIT_RADII[idx];
}

export function fruitName(level) {
  return FRUIT_NAMES[level - 1] ?? '未知';
}

export function fruitColor(level) {
  const colors = [
    '#7b3fe4',
    '#e8344f',
    '#ff8c1a',
    '#f5d547',
    '#6bc04a',
    '#ff4d5a',
    '#ffb7c5',
    '#e8b923',
    '#c49a6c',
    '#3cb371',
    '#ff3b5c',
  ];
  return colors[level - 1] ?? '#aaa';
}

export function isStrictlyIncreasingRadii() {
  for (let i = 1; i < FRUIT_RADII.length; i++) {
    if (FRUIT_RADII[i] <= FRUIT_RADII[i - 1]) return false;
  }
  return true;
}

/** Deterministic PRNG for tests */
export function createRng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

export function randomDropLevel(rng = Math.random) {
  return 1 + Math.floor(rng() * DROP_POOL_MAX);
}

export function createDropQueue(rng = Math.random) {
  return {
    current: randomDropLevel(rng),
    next: randomDropLevel(rng),
    advance() {
      this.current = this.next;
      this.next = randomDropLevel(rng);
    },
  };
}