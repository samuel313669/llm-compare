import { rleToCells } from "../lib/rle.js";
import { createGrid, setCell, step, countLiving } from "../lib/life-core.js";

const rle =
  "38bo$36b2o$26b2o6b2o4b2o$25b3o4b2o4b3o$2bo22bo12bo$2bo21b2o11b3o$32b3o$33b2o$34bo$23b2o$23b2o!";
const cells = rleToCells(rle);
let maxX = 0;
let maxY = 0;
for (const [x, y] of cells) {
  if (x > maxX) maxX = x;
  if (y > maxY) maxY = y;
}
const g = Array.from({ length: maxY + 1 }, () =>
  Array(maxX + 1).fill(".")
);
for (const [x, y] of cells) g[y][x] = "#";
g.forEach((r) => console.log(r.join("")));

const sim = createGrid(400, 200, false);
for (const [x, y] of cells) setCell(sim, x + 20, y + 20, 1);
for (let i = 0; i < 200; i++) step(sim);
console.log("pop", countLiving(sim));