export const MAT = {
  AIR: 0,
  HULL: 1,
  HULL2: 2,
  RECESS: 3,
  METAL: 4,
  GLOW: 5,
  GLOW2: 6,
  FLOOR: 7,
  WALL: 8,
  GLASS: 9,
  ROCK: 10,
  ROCK2: 11,
  ROCK3: 12,
  DARK: 13,
  CORE: 14,
  MISSILE: 15,
};

export const PALETTE = {
  [MAT.HULL]: { color: [0.22, 0.36, 0.42], emit: 0.0, metal: 0.55, rough: 0.42 },
  [MAT.HULL2]: { color: [0.13, 0.22, 0.28], emit: 0.0, metal: 0.48, rough: 0.5 },
  [MAT.RECESS]: { color: [0.04, 0.05, 0.07], emit: 0.0, metal: 0.2, rough: 0.78 },
  [MAT.METAL]: { color: [0.48, 0.56, 0.60], emit: 0.02, metal: 0.92, rough: 0.22 },
  [MAT.GLOW]: { color: [1.00, 0.58, 0.18], emit: 0.85, metal: 0.1, rough: 0.35 },
  [MAT.GLOW2]: { color: [0.35, 0.82, 0.95], emit: 0.8, metal: 0.1, rough: 0.3 },
  [MAT.FLOOR]: { color: [0.10, 0.14, 0.17], emit: 0.0, metal: 0.35, rough: 0.55 },
  [MAT.WALL]: { color: [0.14, 0.21, 0.25], emit: 0.0, metal: 0.4, rough: 0.5 },
  [MAT.GLASS]: { color: [0.35, 0.68, 0.80], emit: 0.18, metal: 0.05, rough: 0.08 },
  [MAT.ROCK]: { color: [0.38, 0.32, 0.28], emit: 0.0, metal: 0.08, rough: 0.86 },
  [MAT.ROCK2]: { color: [0.28, 0.24, 0.22], emit: 0.0, metal: 0.06, rough: 0.9 },
  [MAT.ROCK3]: { color: [0.48, 0.40, 0.34], emit: 0.0, metal: 0.1, rough: 0.8 },
  [MAT.DARK]: { color: [0.08, 0.10, 0.12], emit: 0.0, metal: 0.3, rough: 0.7 },
  [MAT.CORE]: { color: [1.00, 0.70, 0.28], emit: 0.62, metal: 0.05, rough: 0.25 },
  [MAT.MISSILE]: { color: [0.55, 0.58, 0.52], emit: 0.05, metal: 0.7, rough: 0.3 },
};

export function isGlow(m) {
  return m === MAT.GLOW || m === MAT.GLOW2 || m === MAT.CORE;
}

export function isGlass(m) {
  return m === MAT.GLASS;
}
