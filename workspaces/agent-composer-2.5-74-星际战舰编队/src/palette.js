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
  [MAT.HULL]: { color: [0.16, 0.18, 0.34], emit: 0.0, metal: 0.58, rough: 0.4 },
  [MAT.HULL2]: { color: [0.10, 0.11, 0.22], emit: 0.0, metal: 0.5, rough: 0.48 },
  [MAT.RECESS]: { color: [0.03, 0.03, 0.06], emit: 0.0, metal: 0.18, rough: 0.8 },
  [MAT.METAL]: { color: [0.42, 0.44, 0.52], emit: 0.02, metal: 0.9, rough: 0.24 },
  [MAT.GLOW]: { color: [0.95, 0.62, 0.22], emit: 0.82, metal: 0.1, rough: 0.32 },
  [MAT.GLOW2]: { color: [0.72, 0.55, 0.98], emit: 0.78, metal: 0.08, rough: 0.28 },
  [MAT.FLOOR]: { color: [0.08, 0.09, 0.14], emit: 0.0, metal: 0.32, rough: 0.58 },
  [MAT.WALL]: { color: [0.12, 0.13, 0.20], emit: 0.0, metal: 0.38, rough: 0.52 },
  [MAT.GLASS]: { color: [0.42, 0.55, 0.82], emit: 0.16, metal: 0.06, rough: 0.1 },
  [MAT.ROCK]: { color: [0.34, 0.30, 0.32], emit: 0.0, metal: 0.07, rough: 0.88 },
  [MAT.ROCK2]: { color: [0.24, 0.21, 0.23], emit: 0.0, metal: 0.05, rough: 0.92 },
  [MAT.ROCK3]: { color: [0.44, 0.38, 0.40], emit: 0.0, metal: 0.09, rough: 0.82 },
  [MAT.DARK]: { color: [0.06, 0.07, 0.10], emit: 0.0, metal: 0.28, rough: 0.72 },
  [MAT.CORE]: { color: [0.98, 0.78, 0.38], emit: 0.6, metal: 0.06, rough: 0.26 },
  [MAT.MISSILE]: { color: [0.50, 0.52, 0.48], emit: 0.04, metal: 0.68, rough: 0.32 },
};

export function isGlow(m) {
  return m === MAT.GLOW || m === MAT.GLOW2 || m === MAT.CORE;
}

export function isGlass(m) {
  return m === MAT.GLASS;
}