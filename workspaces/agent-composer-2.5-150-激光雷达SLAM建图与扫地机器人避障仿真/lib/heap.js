export class MinHeap {
  constructor() {
    this.nodes = [];
    this.scores = [];
  }
  push(node, score) {
    const nodes = this.nodes;
    const scores = this.scores;
    let i = nodes.length;
    nodes.push(node);
    scores.push(score);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (scores[p] <= score) break;
      nodes[i] = nodes[p];
      scores[i] = scores[p];
      i = p;
    }
    nodes[i] = node;
    scores[i] = score;
  }
  pop() {
    const nodes = this.nodes;
    const scores = this.scores;
    const top = nodes[0];
    const lastN = nodes.pop();
    const lastS = scores.pop();
    if (nodes.length > 0) {
      let i = 0;
      const len = nodes.length;
      while (true) {
        let l = (i << 1) + 1;
        let r = l + 1;
        let smallest = i;
        if (l < len && scores[l] < lastS) smallest = l;
        if (r < len && scores[r] < (smallest === i ? lastS : scores[l]))
          smallest = r;
        if (smallest === i) break;
        nodes[i] = nodes[smallest];
        scores[i] = scores[smallest];
        i = smallest;
      }
      nodes[i] = lastN;
      scores[i] = lastS;
    }
    return top;
  }
  get size() {
    return this.nodes.length;
  }
}