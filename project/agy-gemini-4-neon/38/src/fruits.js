(function (global) {
  'use strict';

  const Suika = (global.Suika = global.Suika || {});

  const CONFIG = Object.freeze({
    CANVAS_WIDTH: 444,
    CANVAS_HEIGHT: 620,
    WALL_LEFT: 12,
    WALL_RIGHT: 432,
    FLOOR_Y: 606,
    DANGER_Y: 108,
    SPAWN_Y: 50,

    // Physics tuning
    FIXED_DT: 1 / 60,
    SUBSTEPS: 8,
    RELAX_PASSES: 2,
    GRAVITY: 1380,
    RESTITUTION: 0.14,
    RESTITUTION_THRESHOLD: 72,
    FRICTION_WALL: 0.34,
    FRICTION_PAIR: 0.36,
    LINEAR_DAMPING: 0.9986,
    ANGULAR_DAMPING: 0.9945,
    POSITION_SLOP: 0.08,
    POSITION_PERCENT: 0.84,

    // Gameplay rules
    DROP_POOL_MAX_INDEX: 4, // Levels 1..5 (indices 0..4)
    DROP_WEIGHTS: Object.freeze([26, 25, 22, 16, 11]),
    DROP_COOLDOWN: 0.4,
    DANGER_GRACE_AGE: 1.5,
    DANGER_COUNTDOWN: 3.0,
    COMBO_WINDOW: 1.45,
    GRAND_SLAM_BASE_SCORE: 1000, // Double crit => 2000 * combo multiplier

    // Persistence keys
    STORAGE_KEY_BEST: 'suika_merge_best_score_v1',
    STORAGE_KEY_BEST_FRUIT: 'suika_merge_best_fruit_v1',
    STORAGE_KEY_MUTED: 'suika_merge_muted_v1',
  });

  /**
   * 11-level fruit evolution chain (strictly increasing radius).
   * 1 葡萄 -> 2 樱桃 -> 3 橘子 -> 4 柠檬 -> 5 猕猴桃 -> 6 番茄 ->
   * 7 桃子 -> 8 菠萝 -> 9 椰子 -> 10 半个西瓜 -> 11 终极无敌大西瓜
   */
  const FRUITS = Object.freeze([
    Object.freeze({
      level: 1,
      id: 'grape',
      name: '葡萄',
      radius: 16,
      score: 2,
      color: '#8b4bc9',
      colorLight: '#c18bf2',
      colorDark: '#532285',
      juiceColor: '#9b59d6',
      outlineColor: '#451a70',
      blushColor: 'rgba(255, 168, 210, 0.55)',
      hasSeeds: false,
    }),
    Object.freeze({
      level: 2,
      id: 'cherry',
      name: '樱桃',
      radius: 22,
      score: 4,
      color: '#e63950',
      colorLight: '#ff7d8e',
      colorDark: '#9e1529',
      juiceColor: '#f03e56',
      outlineColor: '#7a0f1f',
      blushColor: 'rgba(255, 195, 175, 0.55)',
      hasSeeds: false,
    }),
    Object.freeze({
      level: 3,
      id: 'orange',
      name: '橘子',
      radius: 29,
      score: 8,
      color: '#ff8a1f',
      colorLight: '#ffc168',
      colorDark: '#cc5800',
      juiceColor: '#ff962e',
      outlineColor: '#994000',
      blushColor: 'rgba(255, 110, 95, 0.45)',
      hasSeeds: false,
    }),
    Object.freeze({
      level: 4,
      id: 'lemon',
      name: '柠檬',
      radius: 36,
      score: 16,
      color: '#f7d92c',
      colorLight: '#fff394',
      colorDark: '#c9a106',
      juiceColor: '#ffe142',
      outlineColor: '#947400',
      blushColor: 'rgba(255, 138, 128, 0.42)',
      hasSeeds: false,
    }),
    Object.freeze({
      level: 5,
      id: 'kiwi',
      name: '猕猴桃',
      radius: 44,
      score: 30,
      color: '#7ac73c',
      colorLight: '#b9eb75',
      colorDark: '#548f22',
      skinColor: '#9e7447',
      juiceColor: '#8cd649',
      outlineColor: '#5c3f21',
      blushColor: 'rgba(255, 150, 160, 0.42)',
      hasSeeds: true,
      seedColor: '#241a14',
    }),
    Object.freeze({
      level: 6,
      id: 'tomato',
      name: '番茄',
      radius: 53,
      score: 50,
      color: '#ff4838',
      colorLight: '#ff8e78',
      colorDark: '#ba1c11',
      juiceColor: '#ff5242',
      outlineColor: '#87140d',
      blushColor: 'rgba(255, 200, 150, 0.45)',
      hasSeeds: false,
    }),
    Object.freeze({
      level: 7,
      id: 'peach',
      name: '桃子',
      radius: 63,
      score: 80,
      color: '#ff9cb0',
      colorLight: '#ffe1d6',
      colorDark: '#e05a7b',
      juiceColor: '#ffa6b8',
      outlineColor: '#a83c58',
      blushColor: 'rgba(255, 92, 128, 0.42)',
      hasSeeds: false,
    }),
    Object.freeze({
      level: 8,
      id: 'pineapple',
      name: '菠萝',
      radius: 74,
      score: 120,
      color: '#f5b822',
      colorLight: '#ffe77a',
      colorDark: '#bd7a08',
      juiceColor: '#ffc933',
      outlineColor: '#875405',
      blushColor: 'rgba(255, 118, 84, 0.42)',
      hasSeeds: false,
    }),
    Object.freeze({
      level: 9,
      id: 'coconut',
      name: '椰子',
      radius: 86,
      score: 180,
      color: '#8f5d38',
      colorLight: '#fff8ec',
      colorDark: '#57331a',
      juiceColor: '#f7f1e3',
      outlineColor: '#422510',
      blushColor: 'rgba(255, 148, 155, 0.42)',
      hasSeeds: false,
    }),
    Object.freeze({
      level: 10,
      id: 'half_watermelon',
      name: '半个西瓜',
      radius: 98,
      score: 280,
      color: '#f54257',
      colorLight: '#ff8a96',
      colorDark: '#b81d31',
      rindColor: '#2d8a46',
      rindDark: '#165226',
      juiceColor: '#ff4f64',
      outlineColor: '#134721',
      blushColor: 'rgba(255, 195, 195, 0.45)',
      hasSeeds: true,
      seedColor: '#26181a',
    }),
    Object.freeze({
      level: 11,
      id: 'watermelon',
      name: '终极大西瓜',
      radius: 114,
      score: 500,
      color: '#2fa84f',
      colorLight: '#7ce085',
      colorDark: '#165c29',
      stripeColor: '#10451f',
      juiceColor: '#ff4a60',
      outlineColor: '#0c3618',
      blushColor: 'rgba(255, 145, 165, 0.5)',
      hasSeeds: true,
      seedColor: '#241416',
    }),
  ]);

  function pickRandomDropLevel(rng) {
    const r = typeof rng === 'function' ? rng() : Math.random();
    const weights = CONFIG.DROP_WEIGHTS;
    let total = 0;
    for (let i = 0; i < weights.length; i++) total += weights[i];
    let threshold = r * total;
    for (let i = 0; i < weights.length; i++) {
      threshold -= weights[i];
      if (threshold <= 0) return i;
    }
    return 0;
  }

  Suika.CONFIG = CONFIG;
  Suika.FRUITS = FRUITS;
  Suika.pickRandomDropLevel = pickRandomDropLevel;
})(window);
