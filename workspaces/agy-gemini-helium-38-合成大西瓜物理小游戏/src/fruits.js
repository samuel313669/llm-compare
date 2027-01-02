/* Shared constants and 11-level fruit evolution metadata (single source of truth). */
(function (global) {
  'use strict';

  const BOX_WIDTH = 440;
  const BOX_HEIGHT = 580;
  const DANGER_Y = 96;
  const SPAWN_Y = 44;
  const DROP_POOL_MAX_LEVEL = 5;
  const DROP_COOLDOWN = 0.4;
  const SETTLE_GRACE = 1.5;
  const DANGER_DURATION = 3.0;
  const COMBO_WINDOW = 1.25;

  const PHYSICS_CONFIG = Object.freeze({
    gravity: 1320,
    fixedDt: 1 / 60,
    substeps: 8,
    positionPasses: 3,
    slop: 0.08,
    correctionFactor: 0.82,
    restitution: 0.11,
    restitutionThreshold: 58,
    wallFriction: 0.32,
    fruitFriction: 0.36,
    linearDamping: 0.012,
    angularDamping: 0.025,
    sleepLinearSpeed: 10,
    sleepAngularSpeed: 0.12,
    sleepDampFactor: 0.72,
    maxSpeed: 1450,
    maxAngularSpeed: 16,
    mergePushRadiusMult: 2.05,
    mergePushMaxSpeed: 230,
    grandSlamPushRadius: 240,
    grandSlamPushSpeed: 310,
  });

  // Strictly increasing radii: 16 < 21 < 27 < 33 < 40 < 47 < 55 < 63 < 72 < 82 < 94
  // Two level-11 watermelons (diameter 188 * 2 = 376) fit comfortably inside BOX_WIDTH = 440.
  const FRUITS = Object.freeze([
    Object.freeze({
      level: 1,
      id: 'grape',
      name: '葡萄',
      radius: 16,
      mass: 16 * 16,
      mergeScore: 2,
      bodyColor: '#8B46C6',
      highlightColor: '#C492F2',
      shadowColor: '#4F1E7E',
      outlineColor: '#3E1466',
      leafColor: '#58B647',
      stemColor: '#6E4726',
      cheekColor: 'rgba(255, 130, 175, 0.55)',
      juiceColors: Object.freeze(['#9B59D0', '#702FA8', '#D3A6FF', '#58B647']),
      seedColor: null,
      dropWeight: 1.25,
    }),
    Object.freeze({
      level: 2,
      id: 'cherry',
      name: '樱桃',
      radius: 21,
      mass: 21 * 21,
      mergeScore: 4,
      bodyColor: '#E82E52',
      highlightColor: '#FF8599',
      shadowColor: '#9E112D',
      outlineColor: '#680B1E',
      leafColor: '#42B34F',
      stemColor: '#5E3A1E',
      cheekColor: 'rgba(255, 195, 195, 0.52)',
      juiceColors: Object.freeze(['#F0375A', '#BA1736', '#FF8DA1', '#42B34F']),
      seedColor: null,
      dropWeight: 1.15,
    }),
    Object.freeze({
      level: 3,
      id: 'orange',
      name: '橘子',
      radius: 27,
      mass: 27 * 27,
      mergeScore: 8,
      bodyColor: '#FF9824',
      highlightColor: '#FFD170',
      shadowColor: '#D95B0A',
      outlineColor: '#7D3205',
      leafColor: '#49B13D',
      stemColor: '#5C3B1A',
      cheekColor: 'rgba(255, 108, 86, 0.45)',
      juiceColors: Object.freeze(['#FFA63A', '#FF7816', '#FFE084', '#49B13D']),
      seedColor: null,
      dropWeight: 1.0,
    }),
    Object.freeze({
      level: 4,
      id: 'lemon',
      name: '柠檬',
      radius: 33,
      mass: 33 * 33,
      mergeScore: 16,
      bodyColor: '#FFE140',
      highlightColor: '#FFF6A3',
      shadowColor: '#D6A406',
      outlineColor: '#7A5904',
      leafColor: '#55BC3C',
      stemColor: '#6B4F1C',
      cheekColor: 'rgba(255, 146, 118, 0.48)',
      juiceColors: Object.freeze(['#FFE85C', '#F2C010', '#FFF9BA', '#55BC3C']),
      seedColor: null,
      dropWeight: 0.9,
    }),
    Object.freeze({
      level: 5,
      id: 'kiwi',
      name: '猕猴桃',
      radius: 40,
      mass: 40 * 40,
      mergeScore: 32,
      bodyColor: '#8FD63C',
      highlightColor: '#C5F084',
      shadowColor: '#4E9918',
      outlineColor: '#4A311A',
      rindColor: '#A16E3F',
      rindDarkColor: '#6E4521',
      coreColor: '#F3F7C9',
      leafColor: '#65C736',
      stemColor: '#6E4521',
      cheekColor: 'rgba(255, 134, 130, 0.45)',
      juiceColors: Object.freeze(['#92DB3F', '#5CA81B', '#E5F7A3', '#2E2318']),
      seedColor: '#2A2018',
      dropWeight: 0.72,
    }),
    Object.freeze({
      level: 6,
      id: 'tomato',
      name: '番茄',
      radius: 47,
      mass: 47 * 47,
      mergeScore: 64,
      bodyColor: '#FF4B33',
      highlightColor: '#FF9882',
      shadowColor: '#C41D11',
      outlineColor: '#72130D',
      leafColor: '#3BA33C',
      stemColor: '#2F7D2D',
      cheekColor: 'rgba(255, 200, 180, 0.48)',
      juiceColors: Object.freeze(['#FF5A40', '#D92616', '#FFA894', '#3BA33C']),
      seedColor: '#FFE08A',
      dropWeight: 0,
    }),
    Object.freeze({
      level: 7,
      id: 'peach',
      name: '桃子',
      radius: 55,
      mass: 55 * 55,
      mergeScore: 128,
      bodyColor: '#FF9FB5',
      highlightColor: '#FFE0D6',
      shadowColor: '#EB5D88',
      outlineColor: '#872949',
      leafColor: '#56B851',
      stemColor: '#6E4427',
      cheekColor: 'rgba(255, 92, 132, 0.44)',
      juiceColors: Object.freeze(['#FFAEC0', '#FF78A1', '#FFE8DE', '#56B851']),
      seedColor: null,
      dropWeight: 0,
    }),
    Object.freeze({
      level: 8,
      id: 'pineapple',
      name: '菠萝',
      radius: 63,
      mass: 63 * 63,
      mergeScore: 256,
      bodyColor: '#FFD138',
      highlightColor: '#FFF08F',
      shadowColor: '#D68607',
      outlineColor: '#784705',
      leafColor: '#39AD49',
      leafDarkColor: '#217530',
      stemColor: '#6B4E1B',
      cheekColor: 'rgba(255, 118, 92, 0.45)',
      juiceColors: Object.freeze(['#FFD645', '#E89B0C', '#FFF4A8', '#39AD49']),
      seedColor: null,
      dropWeight: 0,
    }),
    Object.freeze({
      level: 9,
      id: 'coconut',
      name: '椰子',
      radius: 72,
      mass: 72 * 72,
      mergeScore: 512,
      bodyColor: '#8F5A34',
      highlightColor: '#BE895D',
      shadowColor: '#532F17',
      outlineColor: '#3A1F0E',
      fleshColor: '#FFFDF5',
      leafColor: '#4CAE47',
      stemColor: '#4C2B14',
      cheekColor: 'rgba(255, 145, 140, 0.46)',
      juiceColors: Object.freeze(['#FFFDF5', '#E9DEC9', '#99643B', '#4CAE47']),
      seedColor: null,
      dropWeight: 0,
    }),
    Object.freeze({
      level: 10,
      id: 'half_watermelon',
      name: '半个西瓜',
      radius: 82,
      mass: 82 * 82,
      mergeScore: 1024,
      bodyColor: '#FF5468',
      highlightColor: '#FF9EAA',
      shadowColor: '#D4223B',
      outlineColor: '#195424',
      rindColor: '#2E9641',
      rindDarkColor: '#154D20',
      pithColor: '#F3F8E4',
      leafColor: '#3DB04E',
      stemColor: '#286E2E',
      cheekColor: 'rgba(255, 200, 208, 0.44)',
      juiceColors: Object.freeze(['#FF5468', '#E02642', '#3CB04E', '#2A1E22']),
      seedColor: '#281C21',
      dropWeight: 0,
    }),
    Object.freeze({
      level: 11,
      id: 'watermelon',
      name: '大西瓜',
      radius: 94,
      mass: 94 * 94,
      mergeScore: 2048, // Doubled to 4096 on 11+11 Grand Slam!
      bodyColor: '#34A244',
      highlightColor: '#7BE06B',
      shadowColor: '#185C24',
      outlineColor: '#0E3B16',
      stripeColor: '#10441B',
      leafColor: '#56CF50',
      stemColor: '#547329',
      cheekColor: 'rgba(255, 118, 140, 0.56)',
      juiceColors: Object.freeze(['#FF4E68', '#38B349', '#FFD84D', '#7CE374', '#261C20']),
      seedColor: '#241B1E',
      dropWeight: 0,
    }),
  ]);

  const GRAND_SLAM_BASE_SCORE = FRUITS[FRUITS.length - 1].mergeScore * 2; // 4096 (double crit!)

  function getFruitDef(level) {
    const idx = Math.max(0, Math.min(FRUITS.length - 1, (level | 0) - 1));
    return FRUITS[idx];
  }

  function pickNextDropLevel(rng) {
    const randFn = typeof rng === 'function' ? rng : Math.random;
    const pool = FRUITS.slice(0, DROP_POOL_MAX_LEVEL);
    let total = 0;
    for (let i = 0; i < pool.length; i++) total += pool[i].dropWeight;
    let pick = randFn() * total;
    for (let i = 0; i < pool.length; i++) {
      pick -= pool[i].dropWeight;
      if (pick <= 0) return pool[i].level;
    }
    return pool[pool.length - 1].level;
  }

  const config = Object.freeze({
    BOX_WIDTH,
    BOX_HEIGHT,
    DANGER_Y,
    SPAWN_Y,
    DROP_POOL_MAX_LEVEL,
    DROP_COOLDOWN,
    SETTLE_GRACE,
    DANGER_DURATION,
    COMBO_WINDOW,
    PHYSICS_CONFIG,
    FRUITS,
    GRAND_SLAM_BASE_SCORE,
    getFruitDef,
    pickNextDropLevel,
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = config;
  }
  global.SuikaConfig = config;
})(typeof window !== 'undefined' ? window : globalThis);
