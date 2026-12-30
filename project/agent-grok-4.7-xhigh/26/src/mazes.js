(function (global) {
  "use strict";

  const EMPTY = 0;
  const WALL = 1;
  const MUD = 2;

  const DIRS4 = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  function idx(grid, x, y) {
    return y * grid.cols + x;
  }

  function inBounds(grid, x, y) {
    return x >= 0 && y >= 0 && x < grid.cols && y < grid.rows;
  }

  function getCell(grid, x, y) {
    if (!inBounds(grid, x, y)) return WALL;
    return grid.cells[idx(grid, x, y)];
  }

  function setCell(grid, x, y, value) {
    if (!inBounds(grid, x, y)) return;
    grid.cells[idx(grid, x, y)] = value;
  }

  function isWalkableCell(grid, x, y) {
    return inBounds(grid, x, y) && getCell(grid, x, y) !== WALL;
  }

  function samePoint(a, b) {
    return a.x === b.x && a.y === b.y;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function rng() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashSeed(seed) {
    if (typeof seed === "number" && Number.isFinite(seed)) {
      return seed >>> 0;
    }
    const text = String(seed);
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRng(seed) {
    if (seed === undefined || seed === null) {
      return function rng() {
        return Math.random();
      };
    }
    return mulberry32(hashSeed(seed));
  }

  function randInt(rng, maxExclusive) {
    if (maxExclusive <= 0) return 0;
    return Math.floor(rng() * maxExclusive);
  }

  function shuffle(list, rng) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = randInt(rng, i + 1);
      const tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function pushStep(steps, type, x, y) {
    steps.push({ type: type, x: x, y: y });
  }

  function paint(grid, steps, type, x, y, value) {
    setCell(grid, x, y, value);
    pushStep(steps, type, x, y);
  }

  function fillAll(grid, steps, value, stepType) {
    for (let y = 0; y < grid.rows; y++) {
      for (let x = 0; x < grid.cols; x++) {
        paint(grid, steps, stepType, x, y, value);
      }
    }
  }

  function oddMaxInside(size) {
    let m = size - 2;
    if (m < 1) return Math.max(0, Math.min(1, size - 1));
    if (m % 2 === 0) m -= 1;
    return Math.max(1, m);
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function nearestWalkable(grid, x, y) {
    x = clamp(x, 0, grid.cols - 1);
    y = clamp(y, 0, grid.rows - 1);
    if (isWalkableCell(grid, x, y)) return { x: x, y: y };

    const seen = new Uint8Array(grid.cols * grid.rows);
    const qx = [x];
    const qy = [y];
    seen[idx(grid, x, y)] = 1;
    let head = 0;
    while (head < qx.length) {
      const cx = qx[head];
      const cy = qy[head];
      head += 1;
      for (let i = 0; i < DIRS4.length; i++) {
        const nx = cx + DIRS4[i][0];
        const ny = cy + DIRS4[i][1];
        if (!inBounds(grid, nx, ny)) continue;
        const id = idx(grid, nx, ny);
        if (seen[id]) continue;
        seen[id] = 1;
        if (isWalkableCell(grid, nx, ny)) return { x: nx, y: ny };
        qx.push(nx);
        qy.push(ny);
      }
    }
    return { x: x, y: y };
  }

  function placeTerminals(grid, steps, startHint, endHint) {
    let start = nearestWalkable(grid, startHint.x, startHint.y);
    let end = nearestWalkable(grid, endHint.x, endHint.y);

    if (samePoint(start, end)) {
      let found = null;
      let best = -1;
      for (let y = 0; y < grid.rows; y++) {
        for (let x = 0; x < grid.cols; x++) {
          if (!isWalkableCell(grid, x, y)) continue;
          if (x === start.x && y === start.y) continue;
          const dist = Math.abs(x - start.x) + Math.abs(y - start.y);
          if (dist > best) {
            best = dist;
            found = { x: x, y: y };
          }
        }
      }
      if (found) end = found;
    }

    setCell(grid, start.x, start.y, EMPTY);
    setCell(grid, end.x, end.y, EMPTY);
    grid.start = { x: start.x, y: start.y };
    grid.end = { x: end.x, y: end.y };
    pushStep(steps, "start", start.x, start.y);
    pushStep(steps, "end", end.x, end.y);
  }

  function isReachable(grid) {
    if (!grid || !grid.start || !grid.end) return false;
    const sx = grid.start.x;
    const sy = grid.start.y;
    const ex = grid.end.x;
    const ey = grid.end.y;
    if (!isWalkableCell(grid, sx, sy) || !isWalkableCell(grid, ex, ey)) return false;
    if (sx === ex && sy === ey) return true;

    const seen = new Uint8Array(grid.cols * grid.rows);
    const qx = [sx];
    const qy = [sy];
    seen[idx(grid, sx, sy)] = 1;
    let head = 0;

    while (head < qx.length) {
      const x = qx[head];
      const y = qy[head];
      head += 1;
      for (let i = 0; i < DIRS4.length; i++) {
        const nx = x + DIRS4[i][0];
        const ny = y + DIRS4[i][1];
        if (!isWalkableCell(grid, nx, ny)) continue;
        const id = idx(grid, nx, ny);
        if (seen[id]) continue;
        if (nx === ex && ny === ey) return true;
        seen[id] = 1;
        qx.push(nx);
        qy.push(ny);
      }
    }
    return false;
  }

  function ensureReachableCorridor(grid, steps) {
    setCell(grid, grid.start.x, grid.start.y, EMPTY);
    setCell(grid, grid.end.x, grid.end.y, EMPTY);
    if (isReachable(grid)) return;

    let x = grid.start.x;
    let y = grid.start.y;
    const tx = grid.end.x;
    const ty = grid.end.y;

    while (x !== tx) {
      x += x < tx ? 1 : -1;
      if (getCell(grid, x, y) === WALL) {
        paint(grid, steps, "carve", x, y, EMPTY);
      }
    }
    while (y !== ty) {
      y += y < ty ? 1 : -1;
      if (getCell(grid, x, y) === WALL) {
        paint(grid, steps, "carve", x, y, EMPTY);
      }
    }
  }

  function generateBacktracker(grid, rng, steps) {
    fillAll(grid, steps, WALL, "wall");

    const startX = 1;
    const startY = 1;
    if (grid.cols < 3 || grid.rows < 3) {
      for (let y = 0; y < grid.rows; y++) {
        for (let x = 0; x < grid.cols; x++) {
          paint(grid, steps, "carve", x, y, EMPTY);
        }
      }
      placeTerminals(grid, steps, { x: 0, y: 0 }, { x: grid.cols - 1, y: grid.rows - 1 });
      return;
    }

    function carve(x, y) {
      paint(grid, steps, "carve", x, y, EMPTY);
    }

    function visit(cx, cy) {
      carve(cx, cy);
      const dirs = shuffle(
        [
          [2, 0],
          [-2, 0],
          [0, 2],
          [0, -2],
        ],
        rng
      );
      for (let i = 0; i < dirs.length; i++) {
        const nx = cx + dirs[i][0];
        const ny = cy + dirs[i][1];
        if (nx <= 0 || ny <= 0 || nx >= grid.cols - 1 || ny >= grid.rows - 1) continue;
        if (getCell(grid, nx, ny) !== WALL) continue;
        carve(cx + dirs[i][0] / 2, cy + dirs[i][1] / 2);
        visit(nx, ny);
      }
    }

    visit(startX, startY);

    placeTerminals(
      grid,
      steps,
      { x: 1, y: 1 },
      { x: oddMaxInside(grid.cols), y: oddMaxInside(grid.rows) }
    );
  }

  function generateDivision(grid, rng, steps) {
    fillAll(grid, steps, EMPTY, "erase");

    if (grid.cols >= 3 && grid.rows >= 3) {
      for (let x = 0; x < grid.cols; x++) {
        paint(grid, steps, "wall", x, 0, WALL);
        paint(grid, steps, "wall", x, grid.rows - 1, WALL);
      }
      for (let y = 1; y < grid.rows - 1; y++) {
        paint(grid, steps, "wall", 0, y, WALL);
        paint(grid, steps, "wall", grid.cols - 1, y, WALL);
      }
      divideChamber(grid, rng, steps, 1, 1, grid.cols - 2, grid.rows - 2);
    }

    placeTerminals(
      grid,
      steps,
      { x: 1, y: 1 },
      { x: Math.max(1, grid.cols - 2), y: Math.max(1, grid.rows - 2) }
    );
  }

  function divideChamber(grid, rng, steps, x, y, w, h) {
    const minRoom = 4;
    const canVertical = w >= minRoom * 2 + 1;
    const canHorizontal = h >= minRoom * 2 + 1;
    if (!canVertical && !canHorizontal) return;

    let horizontal;
    if (!canVertical) horizontal = true;
    else if (!canHorizontal) horizontal = false;
    else if (w > h) horizontal = false;
    else if (h > w) horizontal = true;
    else horizontal = rng() < 0.5;

    if (horizontal) {
      const minY = y + minRoom;
      const maxY = y + h - minRoom - 1;
      if (minY > maxY) return;
      const wallY = minY + randInt(rng, maxY - minY + 1);
      const gapX = x + randInt(rng, w);

      for (let i = 0; i < w; i++) {
        const cx = x + i;
        if (cx === gapX) continue;
        paint(grid, steps, "wall", cx, wallY, WALL);
      }

      divideChamber(grid, rng, steps, x, y, w, wallY - y);
      divideChamber(grid, rng, steps, x, wallY + 1, w, y + h - wallY - 1);
    } else {
      const minX = x + minRoom;
      const maxX = x + w - minRoom - 1;
      if (minX > maxX) return;
      const wallX = minX + randInt(rng, maxX - minX + 1);
      const gapY = y + randInt(rng, h);

      for (let i = 0; i < h; i++) {
        const cy = y + i;
        if (cy === gapY) continue;
        paint(grid, steps, "wall", wallX, cy, WALL);
      }

      divideChamber(grid, rng, steps, x, y, wallX - x, h);
      divideChamber(grid, rng, steps, wallX + 1, y, x + w - wallX - 1, h);
    }
  }

  function generateRandom(grid, rng, steps) {
    fillAll(grid, steps, EMPTY, "erase");

    let start = {
      x: clamp(grid.start && Number.isFinite(grid.start.x) ? grid.start.x : 1, 0, grid.cols - 1),
      y: clamp(
        grid.start && Number.isFinite(grid.start.y) ? grid.start.y : Math.floor(grid.rows / 2),
        0,
        grid.rows - 1
      ),
    };
    let end = {
      x: clamp(
        grid.end && Number.isFinite(grid.end.x) ? grid.end.x : grid.cols - 2,
        0,
        grid.cols - 1
      ),
      y: clamp(
        grid.end && Number.isFinite(grid.end.y) ? grid.end.y : Math.floor(grid.rows / 2),
        0,
        grid.rows - 1
      ),
    };
    if (samePoint(start, end)) {
      end = { x: clamp(start.x + 1, 0, grid.cols - 1), y: start.y };
      if (samePoint(start, end)) {
        end = { x: start.x, y: clamp(start.y + 1, 0, grid.rows - 1) };
      }
    }

    const area = grid.cols * grid.rows;
    const tiny = area < 16;
    const wallP = tiny ? 0.12 : 0.26;
    const mudP = tiny ? 0.1 : 0.18;

    let wallCount = 0;
    let mudCount = 0;

    for (let y = 0; y < grid.rows; y++) {
      for (let x = 0; x < grid.cols; x++) {
        if ((x === start.x && y === start.y) || (x === end.x && y === end.y)) continue;
        const roll = rng();
        if (roll < wallP) {
          paint(grid, steps, "wall", x, y, WALL);
          wallCount += 1;
        } else if (roll < wallP + mudP) {
          paint(grid, steps, "mud", x, y, MUD);
          mudCount += 1;
        }
      }
    }

    if (!tiny) {
      if (wallCount === 0) {
        const spot = firstFreeCell(grid, start, end, rng);
        if (spot) {
          paint(grid, steps, "wall", spot.x, spot.y, WALL);
        }
      }
      if (mudCount === 0) {
        const spot = firstFreeCell(grid, start, end, rng);
        if (spot) {
          paint(grid, steps, "mud", spot.x, spot.y, MUD);
        }
      }
    }

    setCell(grid, start.x, start.y, EMPTY);
    setCell(grid, end.x, end.y, EMPTY);
    grid.start = start;
    grid.end = end;
    pushStep(steps, "start", start.x, start.y);
    pushStep(steps, "end", end.x, end.y);

    ensureReachableCorridor(grid, steps);
  }

  function firstFreeCell(grid, start, end, rng) {
    const candidates = [];
    for (let y = 0; y < grid.rows; y++) {
      for (let x = 0; x < grid.cols; x++) {
        if ((x === start.x && y === start.y) || (x === end.x && y === end.y)) continue;
        if (getCell(grid, x, y) === EMPTY) candidates.push({ x: x, y: y });
      }
    }
    if (!candidates.length) return null;
    return candidates[randInt(rng, candidates.length)];
  }

  function generate(grid, kind, options) {
    if (!grid || !grid.cells) {
      throw new Error("generate requires a grid with cells");
    }
    options = options || {};
    const rng = createRng(options.seed);
    const steps = [];

    if (kind === "backtracker") generateBacktracker(grid, rng, steps);
    else if (kind === "division") generateDivision(grid, rng, steps);
    else if (kind === "random") generateRandom(grid, rng, steps);
    else throw new Error("Unknown maze kind: " + kind);

    if (!isReachable(grid)) {
      ensureReachableCorridor(grid, steps);
    }

    return { grid: grid, steps: steps };
  }

  global.MazeGen = {
    generate: generate,
    createRng: createRng,
    isReachable: isReachable,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
