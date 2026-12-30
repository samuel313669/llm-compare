export class MinHeap {
  constructor(compare = (a, b) => a - b) {
    this.data = [];
    this.compare = compare;
  }

  push(item) {
    this.data.push(item);
    this.bubbleUp(this.data.length - 1);
  }

  pop() {
    if (this.data.length === 0) return undefined;
    const top = this.data[0];
    const end = this.data.pop();
    if (this.data.length > 0) {
      this.data[0] = end;
      this.sinkDown(0);
    }
    return top;
  }

  get size() {
    return this.data.length;
  }

  bubbleUp(i) {
    const { data, compare } = this;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (compare(data[i], data[p]) >= 0) break;
      [data[i], data[p]] = [data[p], data[i]];
      i = p;
    }
  }

  sinkDown(i) {
    const { data, compare } = this;
    const n = data.length;
    while (true) {
      let smallest = i;
      const l = i * 2 + 1;
      const r = l + 1;
      if (l < n && compare(data[l], data[smallest]) < 0) smallest = l;
      if (r < n && compare(data[r], data[smallest]) < 0) smallest = r;
      if (smallest === i) break;
      [data[i], data[smallest]] = [data[smallest], data[i]];
      i = smallest;
    }
  }
}