import { createOpening } from "./opening.js";
import { createEnding } from "./ending.js";
import { createWorld1, createWorld2, createWorld3, createWorld4, createWorld5, createWorld6 } from "./worlds-a.js";
import { createWorld7, createWorld8, createWorld9, createWorld10, createWorld11, createWorld12 } from "./worlds-b.js";
import { createWorld13, createWorld14, createWorld15, createWorld16, createWorld17, createWorld18 } from "./worlds-c.js";
import { createWorld19, createWorld20, createWorld21, createWorld22 } from "./worlds-d.js";

export function createScenes() {
  return [
    createOpening(),
    createWorld1(),
    createWorld2(),
    createWorld3(),
    createWorld4(),
    createWorld5(),
    createWorld6(),
    createWorld7(),
    createWorld8(),
    createWorld9(),
    createWorld10(),
    createWorld11(),
    createWorld12(),
    createWorld13(),
    createWorld14(),
    createWorld15(),
    createWorld16(),
    createWorld17(),
    createWorld18(),
    createWorld19(),
    createWorld20(),
    createWorld21(),
    createWorld22(),
    createEnding(),
  ];
}
