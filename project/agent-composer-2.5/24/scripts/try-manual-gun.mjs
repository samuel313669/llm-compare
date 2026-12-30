import { PATTERNS } from "../lib/patterns.js";
import { createGrid, stampPattern, step, countLiving } from "../lib/life-core.js";

const pat = PATTERNS.gosperGun;
const sim = createGrid(500, 300, false);
stampPattern(sim, pat, 50, 50);
for (let i = 0; i < 500; i++) {
  step(sim);
}
console.log("pop", countLiving(sim));