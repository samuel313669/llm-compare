import { bbox } from "./rle.js";
import { rleToCells } from "./rle.js";

function cellsFromRows(rows) {
  const list = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === "#" || ch === "O") list.push([x, y]);
    }
  });
  return list;
}

function fromRows(name, rows) {
  const cells = cellsFromRows(rows);
  return { name, cells, ...bbox(cells) };
}

function fromRle(name, rle) {
  const cells = rleToCells(rle);
  return { name, cells, ...bbox(cells) };
}

const LWSS_ROWS = [
  ".#..#",
  "#...#",
  "#....",
  ".####",
];

export const PATTERNS = {
  glider: fromRle("Glider", "bo$2bo$3o!"),

  lwss: fromRows("LWSS", LWSS_ROWS),

  rPentomino: fromRle("R-pentomino", "b2o$2ob$o!"),

  pulsar: fromRle(
    "Pulsar",
    "2b3o3b3o2$o4bobo4bo$o4bobo4bo$o4bobo4bo$2b3o3b3o2$2b3o3b3o$o4bobo4bo$o4bobo4bo$o4bobo4bo2$2b3o3b3o2!"
  ),

  gosperGun: fromRle(
    "Gosper Glider Gun",
    "24bo11b$22bobo11b$12b2o6b2o12b2o$11bo3bo4b2o12b2o$2o8bo5bo3b2o14b$2o8bo3bob2o4bobo11b$10bo5bo7bo11b$11bo3bo20b$12b2o!"
  ),
};

export function getPattern(id) {
  return PATTERNS[id] ?? null;
}

export const PATTERN_ORDER = [
  "glider",
  "gosperGun",
  "pulsar",
  "lwss",
  "rPentomino",
];