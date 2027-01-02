export const IN = 256;
export const SIZE = 16;
export const MOMENTUM = 0.9;

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randnFactory(rng) {
  return function () {
    let u = 0;
    let v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
}

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export class MLP {
  constructor(nIn, nHid, nOut, seed) {
    this.nIn = nIn;
    this.nHid = nHid;
    this.nOut = nOut;
    this.rng = mulberry32(seed || 116);
    this.randn = randnFactory(this.rng);
    this.W1 = new Float32Array(nHid * nIn);
    this.b1 = new Float32Array(nHid);
    this.W2 = new Float32Array(nOut * nHid);
    this.b2 = new Float32Array(nOut);
    this.vW1 = new Float32Array(nHid * nIn);
    this.vb1 = new Float32Array(nHid);
    this.vW2 = new Float32Array(nOut * nHid);
    this.vb2 = new Float32Array(nOut);
    this.gW1 = new Float32Array(nHid * nIn);
    this.gb1 = new Float32Array(nHid);
    this.gW2 = new Float32Array(nOut * nHid);
    this.gb2 = new Float32Array(nOut);
    this.z1 = new Float32Array(nHid);
    this.a1 = new Float32Array(nHid);
    this.z2 = new Float32Array(nOut);
    this.p = new Float32Array(nOut);
    this.dz1 = new Float32Array(nHid);
    this.dz2 = new Float32Array(nOut);
    this.init();
  }

  init() {
    const he = Math.sqrt(2 / this.nIn);
    const xa = Math.sqrt(1 / this.nHid);
    for (let i = 0; i < this.W1.length; i++) this.W1[i] = this.randn() * he;
    for (let i = 0; i < this.W2.length; i++) this.W2[i] = this.randn() * xa;
    this.b1.fill(0);
    this.b2.fill(0);
    this.vW1.fill(0);
    this.vb1.fill(0);
    this.vW2.fill(0);
    this.vb2.fill(0);
  }

  softmaxStable(z, out) {
    let max = z[0];
    for (let i = 1; i < z.length; i++) if (z[i] > max) max = z[i];
    let sum = 0;
    for (let i = 0; i < z.length; i++) {
      const e = Math.exp(z[i] - max);
      out[i] = e;
      sum += e;
    }
    const inv = 1 / (sum || 1);
    for (let i = 0; i < z.length; i++) out[i] *= inv;
    return out;
  }

  forward(x) {
    const { nIn, nHid, nOut, W1, b1, W2, b2, z1, a1, z2, p } = this;
    for (let h = 0; h < nHid; h++) {
      let s = b1[h];
      const row = h * nIn;
      for (let i = 0; i < nIn; i++) s += W1[row + i] * x[i];
      z1[h] = s;
      a1[h] = s > 0 ? s : 0;
    }
    for (let c = 0; c < nOut; c++) {
      let s = b2[c];
      const row = c * nHid;
      for (let h = 0; h < nHid; h++) s += W2[row + h] * a1[h];
      z2[c] = s;
    }
    this.softmaxStable(z2, p);
    return p;
  }

  lossOf(label) {
    return -Math.log(Math.max(this.p[label], 1e-12));
  }

  trainBatch(batch, lr) {
    const nIn = this.nIn;
    const nHid = this.nHid;
    const nOut = this.nOut;
    this.gW1.fill(0);
    this.gb1.fill(0);
    this.gW2.fill(0);
    this.gb2.fill(0);
    let lossSum = 0;
    let correct = 0;

    for (let n = 0; n < batch.length; n++) {
      const x = batch[n].x;
      const y = batch[n].y;
      this.forward(x);
      lossSum += this.lossOf(y);
      let pred = 0;
      for (let c = 1; c < nOut; c++) if (this.p[c] > this.p[pred]) pred = c;
      if (pred === y) correct++;

      const dz2 = this.dz2;
      for (let c = 0; c < nOut; c++) dz2[c] = this.p[c] - (c === y ? 1 : 0);

      for (let c = 0; c < nOut; c++) {
        this.gb2[c] += dz2[c];
        const row = c * nHid;
        for (let h = 0; h < nHid; h++) this.gW2[row + h] += dz2[c] * this.a1[h];
      }

      const dz1 = this.dz1;
      for (let h = 0; h < nHid; h++) {
        let s = 0;
        for (let c = 0; c < nOut; c++) s += this.W2[c * nHid + h] * dz2[c];
        dz1[h] = this.z1[h] > 0 ? s : 0;
      }
      for (let h = 0; h < nHid; h++) {
        this.gb1[h] += dz1[h];
        const row = h * nIn;
        const g = dz1[h];
        if (g === 0) continue;
        for (let i = 0; i < nIn; i++) this.gW1[row + i] += g * x[i];
      }
    }

    const inv = 1 / batch.length;
    this.applyGrad(this.W1, this.vW1, this.gW1, lr, inv);
    this.applyGrad(this.b1, this.vb1, this.gb1, lr, inv);
    this.applyGrad(this.W2, this.vW2, this.gW2, lr, inv);
    this.applyGrad(this.b2, this.vb2, this.gb2, lr, inv);
    return { loss: lossSum / batch.length, acc: correct / batch.length };
  }

  applyGrad(param, vel, grad, lr, inv) {
    for (let i = 0; i < param.length; i++) {
      let g = grad[i] * inv;
      if (g > 5) g = 5;
      if (g < -5) g = -5;
      vel[i] = MOMENTUM * vel[i] - lr * g;
      param[i] += vel[i];
    }
  }

  evaluate(data, collectMistakes = true) {
    let loss = 0;
    let correct = 0;
    const C = this.nOut;
    const matrix = Array.from({ length: C }, () => new Int32Array(C));
    const mistakes = [];
    for (let i = 0; i < data.length; i++) {
      const p = this.forward(data[i].x);
      const y = data[i].y;
      loss += -Math.log(Math.max(p[y], 1e-12));
      let pred = 0;
      for (let c = 1; c < C; c++) if (p[c] > p[pred]) pred = c;
      matrix[y][pred]++;
      if (pred === y) correct++;
      else if (collectMistakes) mistakes.push({ x: data[i].x, y, pred, conf: p[pred] });
    }
    const n = data.length || 1;
    return { loss: loss / n, acc: correct / n, matrix, mistakes };
  }
}