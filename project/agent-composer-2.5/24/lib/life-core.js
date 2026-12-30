/**
 * Conway's Game of Life — B3/S23, double-buffered grid.
 */

const DEAD_TRAIL_MAX = 48;

export function createGrid(width, height, wrap = true) {
  const size = width * height;
  return {
    width,
    height,
    wrap,
    alive: new Uint8Array(size),
    next: new Uint8Array(size),
    age: new Uint16Array(size),
    deadAge: new Uint8Array(size),
    generation: 0,
  };
}

function idx(grid, x, y) {
  const { width, height, wrap } = grid;
  if (wrap) {
    x = ((x % width) + width) % width;
    y = ((y % height) + height) % height;
    return y * width + x;
  }
  if (x < 0 || y < 0 || x >= width || y >= height) return -1;
  return y * width + x;
}

export function getCell(grid, x, y) {
  const i = idx(grid, x, y);
  return i < 0 ? 0 : grid.alive[i];
}

export function setCell(grid, x, y, value) {
  const i = idx(grid, x, y);
  if (i < 0) return;
  if (value) {
    grid.alive[i] = 1;
    grid.age[i] = 1;
    grid.deadAge[i] = 0;
  } else {
    grid.alive[i] = 0;
    grid.age[i] = 0;
    grid.deadAge[i] = 0;
  }
}

export function countNeighbors(grid, x, y) {
  let n = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (getCell(grid, x + dx, y + dy)) n++;
    }
  }
  return n;
}

export function step(grid) {
  const { width, height, alive, next, age, deadAge } = grid;
  const w = width;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * w + x;
      const neighbors = countNeighbors(grid, x, y);
      const a = alive[i];
      if (a) next[i] = neighbors === 2 || neighbors === 3 ? 1 : 0;
      else next[i] = neighbors === 3 ? 1 : 0;
    }
  }

  for (let i = 0; i < alive.length; i++) {
    if (alive[i] && !next[i]) deadAge[i] = DEAD_TRAIL_MAX;
    else if (!alive[i] && deadAge[i] > 0) deadAge[i]--;
  }

  for (let i = 0; i < alive.length; i++) {
    const was = alive[i];
    const will = next[i];
    alive[i] = will;
    if (will) age[i] = was ? Math.min(65535, age[i] + 1) : 1;
    else age[i] = 0;
  }

  grid.generation++;
}

export function clearGrid(grid) {
  grid.alive.fill(0);
  grid.next.fill(0);
  grid.age.fill(0);
  grid.deadAge.fill(0);
  grid.generation = 0;
}

export function countLiving(grid) {
  let n = 0;
  for (let i = 0; i < grid.alive.length; i++) if (grid.alive[i]) n++;
  return n;
}

export function stampPattern(grid, pattern, originX, originY) {
  for (const [dx, dy] of pattern.cells) {
    setCell(grid, originX + dx, originY + dy, 1);
  }
}

export function randomSeed(grid, density = 0.25) {
  clearGrid(grid);
  for (let i = 0; i < grid.alive.length; i++) {
    if (Math.random() < density) {
      grid.alive[i] = 1;
      grid.age[i] = 1;
    }
  }
}