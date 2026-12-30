/** Shared game & evolution constants (browser + Node tests). */

export const CANVAS = {
  GAME_W: 480,
  GAME_H: 640,
  LAB_W: 520,
  LAB_H: 640,
};

export const GAME = {
  GRAVITY: 0.35,
  FLAP_VY: -6.2,
  BIRD_X: 80,
  BIRD_R: 10,
  PIPE_W: 52,
  PIPE_GAP: 140,
  PIPE_SPEED: 2.4,
  PIPE_SPAWN_EVERY: 95,
  GROUND_H: 48,
  CEILING: 0,
};

export const NN = {
  INPUTS: 5,
  HIDDEN: 6,
  OUTPUTS: 1,
};

export const EVOLUTION = {
  POPULATION_SIZE: 90,
  ELITE_RATIO: 0.08,
  MUTATION_RATE_DEFAULT: 0.15,
  MUTATION_STRENGTH: 0.35,
  FITNESS_PIPE_WEIGHT: 500,
  FITNESS_FRAME_WEIGHT: 1,
};

export const INPUT_LABELS = [
  "鸟 Y",
  "垂直速度",
  "距管水平",
  "上缺口 Y",
  "下缺口 Y",
];

/** Normalize raw state to ~[0,1] or [-1,1] friendly ranges for MLP. */
export function normalizeInputs(raw, gameH) {
  const h = gameH ?? CANVAS.GAME_H;
  return [
    raw.birdY / h,
    (raw.birdVy + 12) / 24,
    Math.min(1, Math.max(0, raw.pipeDx / 320)),
    raw.gapTopY / h,
    raw.gapBottomY / h,
  ];
}