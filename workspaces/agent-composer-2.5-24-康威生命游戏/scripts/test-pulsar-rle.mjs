import { rleToCells } from "../lib/rle.js";
const rle =
  "2b3o3b3o2$o4bobo4o$o4bobo4o$o4bobo4o$2b3o3b3o2$$2b3o3b3o2$o4bobo4o$o4bobo4o$o4bobo4o$2b3o3b3o2!";
console.log(rleToCells(rle).length);