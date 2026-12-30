import { rleToCells } from "../lib/rle.js";
import { createGrid, setCell, step, countLiving } from "../lib/life-core.js";

const rle =
  "24bo11b$22bobo11b$12b2o6b2o12b2o$11bo3bo4b2o12b2o$2o8bo5bo3b2o14b$2o8bo3bob2o4bobo11b$10bo5bo7bo11b$11bo3bo20b$12b2o!";
const cells = rleToCells(rle);
console.log("cells", cells.length);
const sim = createGrid(500, 300, false);
for (const [x, y] of cells) setCell(sim, x + 20, y + 20, 1);
const pops = [];
for (let i = 0; i < 400; i++) {
  pops.push(countLiving(sim));
  step(sim);
}
console.log("min", Math.min(...pops), "max", Math.max(...pops), "last", pops.at(-1));