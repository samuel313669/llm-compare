import { rleToCells } from "../lib/rle.js";
import { createGrid, setCell, step, countLiving } from "../lib/life-core.js";

const rle =
  "9bo$7bo3bo$b2o2b8o2bo$b2o2bob6o3bo$3bobo2bo$2b2obo4b3o$3bo2bobo2bo$bobo2bo3b3o$2bo2bob6o4bo$o2bo$b2o6b2o!";
const cells = rleToCells(rle);
console.log("n", cells.length);
let maxX = 0,
  maxY = 0;
for (const [x, y] of cells) {
  maxX = Math.max(maxX, x);
  maxY = Math.max(maxY, y);
}
const vis = Array.from({ length: maxY + 1 }, () => Array(maxX + 1).fill("."));
for (const [x, y] of cells) vis[y][x] = "#";
vis.forEach((r) => console.log(r.join("")));

const sim = createGrid(400, 200, false);
for (const [x, y] of cells) setCell(sim, x + 10, y + 10, 1);
const pops = [];
for (let i = 0; i < 300; i++) {
  pops.push(countLiving(sim));
  step(sim);
}
console.log("min", Math.min(...pops), "max", Math.max(...pops), "last", pops[pops.length - 1]);