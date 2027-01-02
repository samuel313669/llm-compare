/** Mulberry32 seeded PRNG — deterministic across Node and browsers. */
export function createRng(seed) {
  let s = seed >>> 0;
  if (s === 0) s = 0x9e3779b9;
  return {
    seed: seed >>> 0,
    next() {
      s += 0x6d2b79f5;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(min, max) {
      if (max < min) return min;
      return Math.floor(this.next() * (max - min + 1)) + min;
    },
    chance(p) {
      return this.next() < p;
    },
    pick(arr) {
      return arr[this.int(0, arr.length - 1)];
    },
    shuffle(arr) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = this.int(0, i);
        const tmp = a[i];
        a[i] = a[j];
        a[j] = tmp;
      }
      return a;
    },
  };
}

/** FNV-1a 32-bit hash so string seeds reproduce the same dungeon. */
export function stringSeed(str) {
  const text = String(str);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function normalizeSeed(seed) {
  if (typeof seed === "number" && Number.isFinite(seed)) return seed >>> 0;
  if (typeof seed === "string" && seed.trim() !== "") {
    const n = Number(seed);
    if (Number.isFinite(n) && String(n) === seed.trim()) return n >>> 0;
    return stringSeed(seed.trim());
  }
  return (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
}
