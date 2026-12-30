import { TYPES } from "./constants.js";
import { shuffleInPlace } from "./prng.js";

export class SevenBag {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.queue = [];
  }

  refill() {
    const bag = TYPES.slice();
    shuffleInPlace(bag, this.rng);
    this.queue.push(...bag);
  }

  next() {
    if (this.queue.length === 0) this.refill();
    return this.queue.shift();
  }

  peek(count) {
    while (this.queue.length < count) this.refill();
    return this.queue.slice(0, count);
  }
}