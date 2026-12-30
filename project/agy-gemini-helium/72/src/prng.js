/**
 * Deterministic PRNG (mulberry32) so simulations and videoExport runs are reproducible.
 */
export class SeededRNG {
  constructor(seed = 0x517cc1b7) {
    this.initial = seed >>> 0;
    this.state = this.initial;
  }

  reset(seed = this.initial) {
    this.initial = seed >>> 0;
    this.state = this.initial;
  }

  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min, max) {
    return min + this.next() * (max - min);
  }

  int(min, maxInclusive) {
    return min + Math.floor(this.next() * (maxInclusive - min + 1));
  }

  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }
}
