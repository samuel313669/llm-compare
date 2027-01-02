var TrafficLab = globalThis.TrafficLab;

TrafficLab.Metrics = class Metrics {
  constructor() {
    this.throughput = 0;
    this.queueHistory = [];
    this._waitSum = 0;
    this._waitN = 0;
  }

  recordExit(v) {
    this.throughput++;
    this._waitSum += v.waitTime;
    this._waitN++;
  }

  sampleQueue(q) {
    this.queueHistory.push(q);
    if (this.queueHistory.length > 80) this.queueHistory.shift();
  }

  avgWait() {
    return this._waitN ? this._waitSum / this._waitN : 0;
  }

  currentQueue(vehicles) {
    let q = 0;
    for (const v of vehicles) {
      const stopS = v.path.stopS;
      if (v.s < stopS && v.v < 3) q++;
    }
    return q;
  }

  axisQueue(vehicles) {
    const out = { ew: { count: 0, wait: 0 }, ns: { count: 0, wait: 0 } };
    for (const v of vehicles) {
      const stopS = v.path.stopS;
      if (v.s >= stopS || v.v >= 12) continue;
      const axis = v.approach === 'E' || v.approach === 'W' ? 'ew' : 'ns';
      out[axis].count++;
      out[axis].wait += v.waitTime;
    }
    return out;
  }

  drawSparkline(ctx, w, h) {
    const data = this.queueHistory;
    ctx.clearRect(0, 0, w, h);
    if (data.length < 2) return;
    const max = Math.max(4, ...data);
    ctx.strokeStyle = '#3d9cf5';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < data.length; i++) {
      const x = (i / (data.length - 1)) * (w - 4) + 2;
      const y = h - 4 - (data[i] / max) * (h - 8);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
};