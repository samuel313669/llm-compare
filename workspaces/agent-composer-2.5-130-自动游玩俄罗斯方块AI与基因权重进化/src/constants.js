export const COLS = 10;
export const ROWS = 20;
export const TYPES = ["I", "J", "L", "O", "S", "T", "Z"];
export const TYPE_INDEX = Object.fromEntries(TYPES.map((t, i) => [t, i + 1]));

export const SPAWN_X = { I: 3, J: 3, L: 3, O: 4, S: 3, T: 3, Z: 3 };

export const LINE_SCORES = [0, 100, 300, 500, 800];
export const LINES_PER_LEVEL = 10;

export const AI = {
  DEFAULT_WEIGHTS: {
    height: -0.510066,
    lines: 0.760666,
    holes: -0.35663,
    bumpiness: -0.184483,
  },
};

export const EVOLUTION = {
  POPULATION_SIZE: 9,
  ELITE_MIN: 2,
  ELITE_MAX: 3,
  MUTATION_RATE: 0.35,
  MUTATION_STRENGTH: 0.45,
  MAX_LINES_PER_GENERATION: 80,
};

export const STORAGE_BEST = "tetrievo-best-v1";