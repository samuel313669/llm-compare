import { PATTERNS } from "../lib/patterns.js";
import { createGrid, stampPattern, step, countLiving } from "../lib/life-core.js";

const pat = PATTERNS.gosperGun;
console.log("cells", pat.cells.length, "bbox", pat.width, pat.height);
const g = createGrid(220, 120, false);
stampPattern(g, pat, 10, 40);
for (let i = 0; i <= 50; i += 10) {
  console.log("gen", g.generation, "pop", countLiving(g));
  for (let j = 0; j < 10; j++) step(g);
}