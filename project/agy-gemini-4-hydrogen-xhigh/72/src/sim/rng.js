// 确定性伪随机数生成器（Mulberry32），确保正常模拟与 videoExport 多帧导出完全一致

export class DeterministicRNG {
  constructor(seed = 0x72a1c9f3) {
    this.state = seed >>> 0;
  }

  setSeed(seed) {
    this.state = seed >>> 0;
  }

  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min, max) {
    return min + (max - min) * this.next();
  }

  int(min, maxInclusive) {
    return Math.floor(this.range(min, maxInclusive + 1));
  }
}
